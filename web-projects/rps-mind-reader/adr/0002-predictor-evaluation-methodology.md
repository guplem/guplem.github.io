# ADR 0002: Predictor Evaluation Methodology: Real People Decide, Plus a Switching Battery

**Status:** Accepted (2026-06)

## Context

`benchmark.js` (ADR 0001) guards the predictor with an opponent battery scored by mean/worst
net over 300-round matches. That rewards *steady-state* accuracy but is blind to **adaptation
speed**: a player who plays one way, then switches tactics mid-game. A real switcher session
(`sample-plays/match91.json`) exposed a multi-round "stuck prediction" failure that
`benchmark.js` still scored as a comfortable win overall.

We needed to (a) measure post-switch recovery, and (b) iterate on fixes without overfitting to
a handful of synthetic opponents or to the single real switcher we had.

## Decision

Add a second-tier evaluation suite under `bench/`, kept separate from the lean `benchmark.js` gate:

- **Opponent taxonomy: 4 failure modes** (`bench/opponents.js`, 15 deterministic seedable
  opponents): `STALE_BIAS` (bias→bias shift), `NOISY` (blurry transitions), `REACTIVE`
  (switch into beat-last-AI, a structural blind spot for player-history contexts), `STRUCTURAL`
  (whole strategy-type change). Each opponent is labeled with the mode it isolates.
- **Post-switch window metrics:** beyond overall net, measure net over the `W` rounds right
  after each strategy switch (`switchPostW10`/`W15`). This is the adaptation-speed signal
  `benchmark.js` lacks.
- **Real people decide.** `bench/human.js` scores a predictor on `bench/fixtures/human-pairs.json`:
  31 pairs of people, ~480 rounds each (OpenNeuro ds006761, CC0). The predictor watches the
  real game, commits a move each round, and is scored against the person's real throw. The
  comparison is paired per person. 25 pairs are for tuning, 6 pairs are held out.
- **A scoreboard with acceptance gates** (`bench/README.md`): the real-people gain,
  `meanNet300`, `worstNet300`, `switchMeanNet80`, `switchPostW10`.
- **`liveNetMatch91` is information, not a gate.** It plays 500 rounds against a simulated
  player fitted to 91 rounds, who remembers only the last round. It favours a bot that
  memorizes the last round. The same simulation fitted to the 50 tuning people preferred the
  previous bot (24.4% against 21.9%), while on the real throws of the same people the current
  bot won (21.8% against 16.4%). The current bot scores +14.1% on `liveNetMatch91`, down from
  +19.9%, and was accepted for that reason.
- **Overfitting guard = held-out real sessions.** Real exported games in `sample-plays/` are
  validation only, looked at *once per final candidate*; tuning uses the synthetic battery and the `tune` pairs. A
  near-zero metric (e.g. worst-vs-random) is judged across multiple seed families, not one.
- **Parameterizable runner** (`bun bench/suite.js --predictor <path>`) so any candidate is
  measured identically and reproducibly (deterministic mulberry32 seeds).
- **Two tiers stay separate:** `benchmark.js` = fast sanity gate everyone runs; `bench/suite.js`
  = deep eval for predictor R&D. A small subset of the hardest switching opponents
  (`bias-then-beatlastai-40`, `noisy-rock-scissors-p60`) was promoted into `benchmark.js` so the
  committed gate at least *sees* the failure mode.

## Consequences

- Predictor changes are judged on adaptation speed + robustness + real-session fidelity, not
  just steady-state net. The `COUNT_DECAY` + `LL_SCORE_FLOOR` change (ADR 0001 history) was
  selected on this scoreboard, and a fast-expert portfolio / aggressive decay were **rejected**
  on it: they won synthetic metrics but regressed held-out real sessions.
- The real-games corpus (`sample-plays/`) is meant to **grow**; each added session strengthens
  the overfitting guard. See `sample-plays/README.md`.
- Iterating on a new strategy follows a fixed workflow (copy predictor → edit → run suite →
  clear gates → apply + tests). See `bench/README.md` and `web-projects/rps-mind-reader/AGENTS.md`.
- The 2026-06 bake-off that established this methodology and the current tuning is archived in
  `bench/history/` (4 research agents × 2 rounds + synthesis).
- The recorded people played each other, not the bot. The corpus cannot measure how a person
  reacts to the bot; `sample-plays/` can, but holds two sessions.
- Cost: a second harness to maintain. Mitigated by keeping it dependency-free, deterministic,
  and runnable with one `bun` command, the same constraints as `benchmark.js`.

Complements ADR 0001 (the algorithm) and root ADR 0007 (rounds-not-model persistence, which lets the
suite replay any session deterministically).
