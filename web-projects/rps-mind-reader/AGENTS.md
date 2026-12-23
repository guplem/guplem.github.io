# rps-mind-reader/AGENTS.md

> **SCOPE:** rps-mind-reader. Read alongside `web-projects/AGENTS.md` (TDD rules) and the root `AGENTS.md`.

## What this is

Rock-paper-scissors vs an adaptive predictor. The interesting code is `predictor.js`; the rest is
a thin app (`app.js` / `game.js` / `storage.js`), a stats page (`stats.js` / `analytics.js`), and
two evaluation harnesses (`benchmark.js`, `bench/`).

## Architecture (`predictor.js`)

- A mixture of small **context models**. Each counts the **turn** (0, 1 or 2 steps round the wheel)
  from an **anchor** move to the player's next move. The anchor gives three families:
  `ABSOLUTE` (anchor = rock, so the turn is the hand), `RELATIVE` (anchor = the player's last
  move) and `SECOND_GUESS` (anchor = the move the other two families would play).
- `consult()` weights each forecast by its recent predictive log-likelihood, blends the forecasts,
  and plays the move with the best expected value. `decide()` and `learn()` both use it.
- **Human prior**: relative contexts start from how 50 real people turn (`PRIOR_*`).
- **Two forgetting layers** so it tracks tactic switches: `CTX_DECAY` ages each model's score
  (*which* model to trust); `COUNT_DECAY` ages the counts (*what* it predicts). `LL_SCORE_FLOOR`
  clamps a weight so the always-on `p0` cannot monopolize.
- **Guard**: `learn()` scores the bot's own plan. When the plan keeps losing, `decide()` plays
  random for 20 to 80 rounds and returns `guarded: true`.
- Why: ADR 0001 (algorithm + history). How we evaluate it: ADR 0002.

## Contracts: do NOT break (they are load-bearing)

- `decide(model, rng)` is **PURE**: reads the model, never mutates, never sees the live move.
- `learn(model, p, a)` is **DETERMINISTIC** (no `Math.random` / `Date`) so `rebuildModel(rounds)`
  reproduces the exact model. Persistence stores **rounds, not the model** (root ADR 0007); the float
  counts from `COUNT_DECAY` are rebuilt on load. Any new state in `learn()` must be replayable
  from history alone.
- Dependency-free, microsecond-cheap (runs per-round on a phone).
- Worst case vs a uniform-random player is **~0 net**. Preserve this.
- A player who runs a copy of this public code must not drain the bot. The guard limits the loss
  to about 10% net; without it the loss is 99.8%. `predictor.test.js` holds the limit.

## Three evaluation harnesses

| Tool | Use | Speed |
|---|---|---|
| `bun benchmark.js` | quick general gate: 14 opponents, mean/worst net @300 rounds | fast |
| `bun bench/human.js` | **the deciding metric**: 62 real people, ~480 rounds each | fast |
| `bun bench/suite.js` | deep eval: switching battery + post-switch recovery + real-session scoreboard | slower |

Run `bench/human.js` and `bench/suite.js` whenever you touch predictor logic. Full workflow + acceptance gates:
`bench/README.md`.

## Iterating on a strategy

1. `cp predictor.js bench/candidate.js`; edit the **copy** only.
2. Run `bun bench/human.js --predictor bench/candidate.js`, then `bun bench/suite.js` with the same
   flag and `--seeds 80`.
3. Clear **all** acceptance gates (in `bench/README.md`) and beat production on your target metric.
4. Tune on the **synthetic** battery and on the `tune` split of real people. Look at
   `--split holdout` and `sample-plays/` only once per final candidate (overfitting guard).
5. Win → apply to `predictor.js`, extend `predictor.test.js` (esp. replay determinism), update
   ADR 0001 history, delete the candidate.
6. Big exploration → `/research-agents` (scaffolds a fresh `planning-workspace/`); archive into
   `bench/history/` when done.

## Strategies tried & rejected: don't re-tread (full data in `bench/history/`)

| Idea | Verdict | Why |
|---|---|---|
| `COUNT_DECAY=0.995` (count aging) | **ADOPTED** | fixes post-switch stuck-prediction; both real sessions improve |
| `LL_SCORE_FLOOR` clamp | **ADOPTED** | stops `p0` monopolizing the vote; +2pp real switcher, ~zero cost |
| Relative contexts (count turns, not hands) | **ADOPTED** | the biggest gain so far: about +4pp on real people, and better on every synthetic average |
| Human prior | **ADOPTED** | about +3pp in the first 50 rounds, no cost later |
| Second-guess contexts + guard | **ADOPTED** | beats a player who counters the habit-based move; bounds the loss to a copy of the bot |
| Gradient-learned (logistic) mixing weights | rejected | equal at best to the softmax weights, worse at high learning rates |
| Deep absolute contexts (`p4`, `p5`), `o1/o2/po1/ai1/ao1/pa1/pa2` | removed | the relative family covers them; extra models only dilute the vote |
| Fast-expert **portfolio** (dual `CTX_DECAY`) | rejected | wins synthetic switching but **regresses held-out real sessions**; ~2× cost. Shelved next lever IF the noisy worst-case becomes a priority |
| Aggressive decay (`CD ≤ 0.98`) | rejected | craters real-session net (overfits abrupt synthetic switches) |
| Alt selectors (hard-argmax / Hedge / EXP3) | rejected | no gain over softmax-of-llScore |
| Per-context-order decay / reactive-context `CTX_DECAY` split | rejected | no material gain for the complexity |

## Known limitations (current predictor)

- A cold `bias → beat-last-AI` switch and long noisy phases stay briefly negative in the ~10
  rounds right after the switch (those opponents are net-positive overall). The reactive blind
  spot is structural: contexts that read the bot's moves need a few rounds of post-switch data.
  Measured in `bench/history/synthesis.md` §5.

## Gotchas

- `bench/` files import `../game.js` etc. (one level up). The old bake-off scratch copies lived
  two levels deep (`../../`). Don't copy their import paths into `bench/`.
- `COUNT_DECAY` makes counts **floats**; the `predictor.test.js` replay-equality test still holds
  (fixed-order IEEE-754 is deterministic). If you add count-touching logic, keep the op order fixed.
- The `vs-model` numbers in `bench/suite.js` and `realplay-bench.js` are **not a gate**. Their
  simulated player remembers only the last round, so they favour a bot that memorizes it. On 50
  real people they rank the bots in the opposite order to the real throws (ADR 0002).
- `sample-plays/match91.json` is the real switcher that motivated the current design. Keep it.
