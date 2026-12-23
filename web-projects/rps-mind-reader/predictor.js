// Pure adaptive opponent for rock-paper-scissors. No DOM access -- safe to import
// from tests. It predicts the player's NEXT move and plays the counter.
//
// ALGORITHM -- a mixture of small CONTEXT MODELS. Each one forecasts the player's next
// move from a different slice of recent history. The bot weights each forecast by how
// well that model predicted this player lately, blends them, and plays the move with the
// best expected value against the blend. ADR 0001 records why, and what was rejected.
//
//   1. CONTEXTS. Each context counts what the player did next, per situation (key).
//      It counts a TURN: how many steps round the rock -> paper -> scissors wheel the
//      player moved away from an ANCHOR move. The anchor gives three families:
//        - absolute (anchor = rock): "after paper, this player throws rock".
//        - relative (anchor = the player's last move): "after a loss, this player turns
//          one step on". One observation teaches the habit for all three hands, so this
//          family learns about three times faster.
//        - second-guess (anchor = the move the bot would play from the two families
//          above): "this player throws what beats my obvious move".
//
//   2. HUMAN PRIOR. Relative contexts start from how real people turn, not from zero:
//      people rarely repeat a hand, and they tend to keep turning in one direction.
//      The prior counts as PRIOR_WEIGHT observations, so real data soon outweighs it.
//
//   3. WEIGHTS. Each context keeps a recency-decayed sum of the LOG-LIKELIHOOD that it
//      gave to the player's real moves. Its weight is exp(LL_ETA * score), with a floor.
//      Old scores and old counts both fade, which tracks a player who changes tactics.
//
//   4. GUARD. The bot scores its own plan each round. When the plan keeps losing, the
//      player has read the bot, so the bot plays uniform random for a while. Random play
//      cannot be beaten on average. Each relapse doubles the random stretch.
//
// FAIRNESS + PERSISTENCE CONTRACT (matches the rest of the project):
//   decide(model, rng)  -- PURE: reads only the model, never the live player move.
//   learn(model, p, a)  -- DETERMINISTIC (no Math.random / Date), so replaying the
//                          stored rounds rebuilds the exact model (see root ADR 0007).
// Only depends on ./game.js. Runs in microseconds per round on a phone.

import { MOVES, shift, gameValue, judge } from "./game.js";

// ---- Tunables (chosen on synthetic opponents + the "tune" split of real people) -----

const CTX_DECAY = 0.96; // fading of the log-likelihood scores, per round
const COUNT_DECAY = 0.995; // fading of the counts, per round; half-life ~138 rounds
const LL_ETA = 0.6; // softmax sharpness over predictive accuracy
const KT = 0.5; // add-K smoothing pseudo-count (Krichevsky-Trofimov)
const UNIFORM_LL = Math.log(1 / 3); // log-likelihood credited to a model with no forecast
// Floor on a score when it becomes a weight: a model that is always wrong counts no less
// than one that never forecast. Never stored back into llScores, so replay stays exact.
const LL_SCORE_FLOOR = UNIFORM_LL / (1 - CTX_DECAY); // ~-27.47
const HISTORY_CAP = 6; // rounds of raw history kept: one more than the deepest context reads

// Chance that a person turns [0, 1, 2] steps from the last hand: overall, and given the
// last turn. Measured on the "tune" split of bench/fixtures/human-pairs.json (50 people).
const PRIOR_WEIGHT = 3; // how many observations the prior is worth
const PRIOR_ANY = [0.27, 0.35, 0.38];
const PRIOR_AFTER_TURN = [
  [0.28, 0.34, 0.38], // repeated the hand
  [0.27, 0.43, 0.3], // turned one step (rock -> paper)
  [0.27, 0.28, 0.45], // turned two steps (rock -> scissors)
];

const GUARD_DECAY = 0.9; // fading of the bot's own recent form
const GUARD_LIMIT = 5; // form at -5 starts a random stretch; +5 clears the record
const GUARD_MIN_ROUNDS = 20;
const GUARD_MAX_ROUNDS = 80;

export function createModel() {
  return {
    n: 0,
    llScores: {}, // contextId -> recency-decayed log-likelihood of the player's real moves
    tables: {}, // contextId -> (key -> [count of turn 0, turn 1, turn 2])
    pHist: [], // player moves (most recent last)
    aHist: [], // AI moves
    oHist: [], // outcomes, player view: "win" | "loss" | "tie"
    // form: faded net result of the bot's own plan. roundsLeft: random rounds still to play.
    guard: { form: 0, roundsLeft: 0, nextLength: GUARD_MIN_ROUNDS },
  };
}

// ---- Context definitions --------------------------------------------------
// Each context: id, key(model) -> string, or null to abstain (not enough history), and
// for relative contexts prior(model) -> the starting distribution.

// Steps round the wheel from one move to another: 0, 1 or 2.
const turn = (from, to) => (MOVES.indexOf(to) - MOVES.indexOf(from) + 3) % 3;
const back = (hist, i = 1) => hist[hist.length - i];

// The last `count` turns in a history of moves, most recent first. Null when too short.
function lastTurns(hist, count) {
  if (hist.length < count + 1) return null;
  let key = "";
  for (let i = 1; i <= count; i++) key += turn(back(hist, i + 1), back(hist, i));
  return key;
}

// The last `count` outcomes, most recent first. Null when too short.
function lastOutcomes(m, count) {
  return m.oHist.length < count ? null : m.oHist.slice(-count).reverse().join();
}

const join = (...parts) => (parts.includes(null) ? null : parts.join("|"));

const ABSOLUTE = [
  // The player's last 0..3 moves (variable-order Markov). p0 is the plain frequency.
  ...[0, 1, 2, 3].map((order) => ({
    id: "p" + order,
    key: (m) => (m.pHist.length < order ? null : m.pHist.slice(m.pHist.length - order).join()),
  })),
  // The whole last round: both moves, and so the outcome too.
  { id: "pao1", key: (m) => (m.pHist.length ? back(m.pHist) + "|" + back(m.aHist) : null) },
];

const priorAny = () => PRIOR_ANY;
const priorAfterTurn = (m) => PRIOR_AFTER_TURN[turn(back(m.pHist, 2), back(m.pHist))];

const RELATIVE = [
  { id: "r0", prior: priorAny, key: (m) => (m.pHist.length ? "" : null) },
  // r + o: the last outcomes -> win-stay / lose-shift.
  { id: "ro1", prior: priorAny, key: (m) => lastOutcomes(m, 1) },
  { id: "ro2", prior: priorAny, key: (m) => lastOutcomes(m, 2) },
  // r + t: the player's last turns -> cycles and repeating patterns.
  ...[1, 2, 3, 4].map((count) => ({
    id: "rt" + count,
    prior: priorAfterTurn,
    key: (m) => lastTurns(m.pHist, count),
  })),
  // r + ot: outcomes and turns together.
  { id: "rot1", prior: priorAfterTurn, key: (m) => join(lastOutcomes(m, 1), lastTurns(m.pHist, 1)) },
  { id: "rot2", prior: priorAfterTurn, key: (m) => join(lastOutcomes(m, 2), lastTurns(m.pHist, 1)) },
  { id: "rot3", prior: priorAfterTurn, key: (m) => join(lastOutcomes(m, 2), lastTurns(m.pHist, 2)) },
  // r + a: how the bot itself just turned.
  { id: "ra1", prior: priorAny, key: (m) => join(lastOutcomes(m, 1), lastTurns(m.aHist, 1)) },
];

const SECOND_GUESS = [
  { id: "g0", key: () => "" },
  { id: "g1", key: (m) => lastOutcomes(m, 1) },
];

// ---- Estimation helpers ---------------------------------------------------

// Smoothed distribution over the player's next move, in MOVES order. Null when the
// context has neither data nor a prior (so it abstains).
function forecastFrom(counts, prior, anchor) {
  const total = counts ? counts[0] + counts[1] + counts[2] : 0;
  if (total <= 0 && !prior) return null;
  const priorWeight = prior ? PRIOR_WEIGHT : 0;
  const denom = total + priorWeight + 3 * KT;
  return MOVES.map((move) => {
    const t = turn(anchor, move);
    return ((counts ? counts[t] : 0) + (prior ? priorWeight * prior[t] : 0) + KT) / denom;
  });
}

// AI move with the best expected game value against `dist` (weights need not sum to 1).
// Near-ties break by MOVES order -> deterministic, whatever the float noise.
function bestResponse(dist) {
  let best = MOVES[0];
  let bestEv = -Infinity;
  for (const move of MOVES) {
    const ev = MOVES.reduce((sum, player, i) => sum + dist[i] * gameValue(move, player), 0);
    if (ev > bestEv + 1e-12) {
      bestEv = ev;
      best = move;
    }
  }
  return best;
}

export function randomMove(rng = Math.random) {
  return MOVES[Math.floor(rng() * MOVES.length)] || MOVES[0];
}

// Ask every context for its forecast. Returns the blended distribution, the move to play,
// and the per-context entries that learn() updates. Null at cold start.
function consult(model) {
  const entries = [];
  const mix = [0, 0, 0];
  let totalWeight = 0;

  const ask = (contexts, anchor) => {
    for (const c of contexts) {
      const key = c.key(model);
      const forecast =
        key == null ? null : forecastFrom(model.tables[c.id]?.[key], c.prior?.(model), anchor);
      entries.push({ id: c.id, key, anchor, forecast });
      if (!forecast) continue;
      const weight = Math.exp(LL_ETA * (Math.max(LL_SCORE_FLOOR, model.llScores[c.id] || 0) - LL_SCORE_FLOOR));
      forecast.forEach((p, i) => (mix[i] += weight * p));
      totalWeight += weight;
    }
  };

  ask(ABSOLUTE, MOVES[0]);
  ask(RELATIVE, back(model.pHist) ?? MOVES[0]);
  if (totalWeight <= 0) return { entries, move: null, mix: null };
  ask(SECOND_GUESS, bestResponse(mix)); // reads the mix BEFORE its own forecasts join it
  return { entries, move: bestResponse(mix), mix: mix.map((x) => x / totalWeight) };
}

// Decide the AI move. PURE: never mutates the model, never sees the live move.
// `guarded` is true when the bot chose random play because the player has read it.
export function decide(model, rng = Math.random) {
  const guarded = model.guard.roundsLeft > 0;
  const { move, mix } = guarded ? { move: null } : consult(model);
  if (!move) {
    return { aiMove: randomMove(rng), predictedPlayerMove: null, confident: false, confidence: null, guarded };
  }
  // Report the move the AI actually counters, so the UI's "I predicted X" always
  // matches the move played: aiMove === counter(predictedPlayerMove). The confidence
  // is the blended probability of that move.
  const predictedPlayerMove = shift(move, 2);
  return {
    aiMove: move,
    predictedPlayerMove,
    confident: true,
    confidence: mix[MOVES.indexOf(predictedPlayerMove)],
    guarded,
  };
}

// Score the bot's own plan, and start or end a random stretch. It scores the PLAN, not the
// move played, so it stays deterministic.
function updateGuard(guard, plannedMove, playerMove) {
  if (plannedMove) guard.form = GUARD_DECAY * guard.form + gameValue(plannedMove, playerMove);
  if (guard.roundsLeft > 0) {
    guard.roundsLeft--;
    if (guard.roundsLeft === 0) guard.form = 0;
  } else if (guard.form <= -GUARD_LIMIT) {
    guard.roundsLeft = guard.nextLength;
    guard.nextLength = Math.min(GUARD_MAX_ROUNDS, guard.nextLength * 2);
  } else if (guard.form >= GUARD_LIMIT) {
    guard.nextLength = GUARD_MIN_ROUNDS;
  }
}

// Feed a revealed round back in. Mutates + returns the model. DETERMINISTIC so that
// replaying stored rounds reproduces the model exactly (persistence). Every forecast is
// scored as it stood BEFORE this round; then counts fade, then the new turn is counted.
export function learn(model, playerMove, aiMove) {
  if (!MOVES.includes(playerMove) || !MOVES.includes(aiMove)) return model;

  const { entries, move } = consult(model);
  updateGuard(model.guard, move, playerMove);

  for (const { id, forecast } of entries) {
    const ll = forecast ? Math.log(forecast[MOVES.indexOf(playerMove)]) : UNIFORM_LL;
    model.llScores[id] = CTX_DECAY * (model.llScores[id] || 0) + ll;
  }

  // Fade BEFORE the count bump so the new observation keeps full weight 1.0.
  for (const table of Object.values(model.tables)) {
    for (const counts of Object.values(table)) {
      for (let t = 0; t < 3; t++) counts[t] *= COUNT_DECAY;
    }
  }

  for (const { id, key, anchor } of entries) {
    if (key == null) continue;
    const table = (model.tables[id] ??= {});
    (table[key] ??= [0, 0, 0])[turn(anchor, playerMove)] += 1;
  }

  model.pHist.push(playerMove);
  model.aHist.push(aiMove);
  model.oHist.push(judge(playerMove, aiMove));
  for (const hist of [model.pHist, model.aHist, model.oHist]) {
    if (hist.length > HISTORY_CAP) hist.shift();
  }
  model.n++;
  return model;
}

// Rebuild a model by replaying stored rounds. Because learn() is deterministic this
// reproduces the exact live model -- which is how persistence works: we store
// rounds, not the model (see root ADR 0007).
export function rebuildModel(rounds) {
  const model = createModel();
  if (!Array.isArray(rounds)) return model;
  for (const r of rounds) {
    if (r && MOVES.includes(r.p) && MOVES.includes(r.a)) learn(model, r.p, r.a);
  }
  return model;
}
