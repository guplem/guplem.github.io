# RPS Mind Reader

Rock-paper-scissors against an AI that learns your habits and tries to beat you. The more you play, the better it reads you — so the only way to win consistently is to stay genuinely unpredictable.

## Features

- **An opponent that learns** — a lightweight prediction engine studies your past moves and plays the counter to whatever it thinks you'll throw next. It starts near random and sharpens as it gathers data.
- **It predicts, and shows its hand** — the AI commits its move from your history *before* you reveal yours, and each round tells you what it predicted and how confident it was (e.g. "I predicted you'd throw Rock (62%)").
- **Full stats** — separate Wins / Losses / Ties counters with percentages, a three-segment progress bar, your win rate, and current/best win streaks.
- **Quick-reference pills** — a horizontally-scrollable strip of your recent throws (you vs AI, colour-coded by outcome) sits right under the buttons, so you can watch your own patterns while you pick.
- **Statistics page** — a dedicated page (linked from the stats card) that charts your wins, losses and ties over time with a hand-drawn **SVG line chart** (no charting library), a companion **prediction-confidence-over-time** chart showing how sure the AI was each round, plus win rate, recent form, best/worst streaks, and a breakdown of how predictable your move choices have been.
- **Colour-coded history** — recent rounds listed newest-first (green win / red loss / grey tie), each showing both hands plus what the AI predicted and its confidence that round.
- **Export your plays** — download your full match history as a JSON file, handy for sharing or offline analysis.
- **Remembers you** — your history and the AI's memory are saved on your device, so the bot keeps learning across visits. A **Reset** button wipes everything.
- **Plays everywhere** — responsive layout for phones and desktops, with `R` / `P` / `S` (or `1` / `2` / `3`) keyboard shortcuts.

## How the AI works

Instead of a heavy neural network, the bot is a small **mixture of context models**.
Each model forecasts your next move from a different slice of history:

- **Which hand** you throw after your last moves, or after the last round.
- **Which way you turn** from your last hand: repeat it, go one step on (rock to paper),
  or two. One example teaches the bot the habit for all three hands, so it learns fast.
- **Whether you outguess it**: if you often beat the bot's obvious move, it expects that too.

The bot trusts each model by how well it has predicted *you* lately. It blends the
forecasts and plays the move with the best **expected value**. That is how it punishes even
50/50 habits like "never repeat the same throw". Old habits fade from its memory, so it
re-reads you after you switch tactics.

It also starts with a little knowledge of people in general, measured on 50 real players:
they rarely repeat a hand, and they tend to keep turning the same way. If its own plan keeps
losing, you have read it, so it plays at random for a while. Random play cannot be beaten on
average.

The design was chosen by measurement: a set of scripted opponents, plus real games between
people that `bench/human.js` replays. See
[ADR 0001](adr/0001-custom-statistical-predictor-no-ml-library.md) for the reasoning, and
[root ADR 0007](../../adr/0007-localstorage-for-private-session-persistence.md) for why
state is kept in `localStorage`.

## How to Run

This is a **fully static** site — HTML, CSS, and JavaScript that run entirely in
the browser, with no backend, no build step, and no external requests. It deploys
to **GitHub Pages as-is** (GitHub Pages just serves the files; everything else
happens client-side, and game state lives in `localStorage`).

For local preview, serve the files over HTTP with any static server — for example:

```bash
# From the repository root
python -m http.server 8000
```

Then open `http://localhost:8000/web-projects/rps-mind-reader/`.

> Note: the project uses native ES modules, so opening `index.html` straight from
> the filesystem (`file://`) is blocked by browsers. Use any HTTP server locally
> (the command above, `npx serve`, a VS Code Live Server, etc.) — or just the live
> GitHub Pages URL, which serves over HTTPS and works out of the box.

## Tests

The game rules and the prediction engine are covered by tests using Bun's
built-in test runner.

```bash
# From the project folder
bun test
```

## Benchmark

`benchmark.js` is a dev-only harness (not loaded by the game) that pits any
predictor against a battery of opponent strategies and reports net win rate. Use it
to measure and improve the AI over time:

```bash
# From the project folder
bun benchmark.js
```

It also benchmarks a `candidate.js` alongside the current `predictor.js` if one is
present, so a new algorithm can be compared head-to-head before replacing the
incumbent.

`realplay-bench.js` measures the predictor against **real exported human play**:
drop a session exported via the game's *Export* button into `sample-plays/` (or
pass a path) and run `bun realplay-bench.js`. It reports how the bot fares against
your fixed sequence, against a reactive model built from your play, and the oracle
ceiling — the most edge any predictor could extract from that style.

For deeper work on the AI — measuring how fast it recovers when you change tactics
mid-game — `bench/` holds a richer evaluation suite (a switching-opponent battery
with post-switch recovery metrics and acceptance gates), and
`bench/human.js` scores the bot on 31 recorded games between real people. See
[`bench/README.md`](bench/README.md) for the iteration workflow and
[`AGENTS.md`](AGENTS.md) for the design notes and the log of strategies already
tried and rejected.

## Tech Stack

Vanilla HTML, CSS, and JavaScript (ES modules). No frameworks, no dependencies.

## Live Version

[triunitystudios.com/web-projects/rps-mind-reader](https://triunitystudios.com/web-projects/rps-mind-reader/)
