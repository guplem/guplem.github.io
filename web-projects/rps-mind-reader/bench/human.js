// Dev-only: how well does a predictor read REAL people? NOT loaded by the game.
//
// Run:  bun bench/human.js                                  # tune split, predictor.js
//       bun bench/human.js --predictor bench/candidate.js   # paired against predictor.js
//       bun bench/human.js --split holdout                  # once per final candidate
//
// Data: bench/fixtures/human-pairs.json, 31 pairs of people who played ~480 rounds each
// against each other. Each person counts as one player to read, so a pair gives two.
//
// Method ("follow replay"): the predictor watches the real game. Each round it commits a
// move, the script scores that move against the person's real throw, then the predictor
// learns the round as it happened, with the REAL opponent's throw. The person's reactions
// therefore stay valid, unlike in a replay that swaps the opponent's moves.
// Limit: these people did not face the bot, so this cannot measure reactions to the bot.

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join, resolve } from "path";
import { MOVES, gameValue } from "../game.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const LETTER = { r: "rock", p: "paper", s: "scissors" };

// One list of { p, a } rounds per person.
export function loadPlayers(split) {
  const { pairs } = JSON.parse(readFileSync(join(HERE, "fixtures/human-pairs.json"), "utf8"));
  return pairs
    .filter((pair) => pair.split === split)
    .flatMap(({ a, b }) => [[a, b], [b, a]])
    .map(([own, other]) => [...own].map((c, i) => ({ p: LETTER[c], a: LETTER[other[i]] })));
}

// Net per round (AI view) for one person, over rounds [from, to).
// A random fallback move scores its expected value, 0, by averaging the three moves.
export function followNet(predictor, rounds, from = 0, to = Infinity) {
  const model = predictor.createModel();
  let net = 0;
  let count = 0;
  rounds.slice(0, to).forEach(({ p, a }, i) => {
    if (i >= from) {
      for (const u of [1 / 6, 3 / 6, 5 / 6]) {
        net += gameValue(predictor.decide(model, () => u).aiMove, p) / MOVES.length;
      }
      count++;
    }
    predictor.learn(model, p, a);
  });
  return count ? net / count : 0;
}

const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
const stdErr = (xs) => {
  const mu = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - mu) ** 2, 0) / (xs.length - 1) / xs.length);
};
const pct = (x) => (x >= 0 ? "+" : "") + (100 * x).toFixed(1) + "%";

async function main() {
  const arg = (name) => {
    const i = process.argv.indexOf(name);
    return i > 0 ? process.argv[i + 1] : null;
  };
  const split = arg("--split") ?? "tune";
  const players = loadPlayers(split);
  if (!players.length) throw new Error(`No players in split "${split}". Use tune or holdout.`);
  const production = await import("../predictor.js");
  const candidate = arg("--predictor") ? await import(resolve(process.cwd(), arg("--predictor"))) : null;
  console.log(`\n=== real people, split "${split}" (${players.length} players) ===`);
  for (const [label, from, to] of [["all rounds", 0, Infinity], ["rounds 1-20", 0, 20], ["rounds 1-50", 0, 50]]) {
    const base = players.map((r) => followNet(production, r, from, to));
    let line = `  ${label.padEnd(12)} production ${pct(mean(base))} ± ${pct(stdErr(base)).slice(1)}`;
    if (candidate) {
      const nets = players.map((r) => followNet(candidate, r, from, to));
      const gain = nets.map((x, i) => x - base[i]);
      line += `   candidate ${pct(mean(nets))}   gain ${pct(mean(gain))} ± ${pct(stdErr(gain)).slice(1)}`;
    }
    console.log(line);
  }
}

if (import.meta.main) await main();
