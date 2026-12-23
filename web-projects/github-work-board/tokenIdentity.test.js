import { describe, expect, test } from "bun:test";
import {
  MASK,
  describeTokenFound,
  describeTokenReach,
  failedReads,
  maskToken,
  offersTokenSettings,
  suggestedTokenName,
  keepProvedRows,
} from "./tokenIdentity.js";

describe("maskToken", () => {
  // Enough to tell two tokens apart against GitHub's own list, and obviously a
  // secret with most of it removed, so it needs no word to explain it.
  test("shows the last four characters behind a mask", () => {
    expect(maskToken("github_pat_11ABCDEFaohu")).toBe(`${MASK}aohu`);
  });

  test("never shows a short token in full", () => {
    expect(maskToken("abc")).toBe(MASK);
    expect(maskToken("abcd")).toBe(MASK);
    expect(maskToken("abcde")).toBe(`${MASK}bcde`);
  });

  test("answers with nothing when there is no token", () => {
    expect(maskToken("")).toBe("");
    expect(maskToken(null)).toBe("");
    expect(maskToken(7)).toBe("");
  });
});

describe("suggestedTokenName", () => {
  // A name the reader can change, but never an empty row. The suggestion comes
  // from where this token actually found work, which is the useful fact.
  test("suggests the owners the token found work in", () => {
    expect(suggestedTokenName({ owners: ["Galtea-AI"] }, 1)).toBe("Galtea-AI");
    expect(suggestedTokenName({ owners: ["guplem", "Galtea-AI"] }, 0)).toBe("guplem, Galtea-AI");
  });

  test("falls back to its place in the list when it found nothing", () => {
    expect(suggestedTokenName({ owners: [] }, 0)).toBe("Token 1");
    expect(suggestedTokenName({}, 2)).toBe("Token 3");
    expect(suggestedTokenName(null, 0)).toBe("Token 1");
  });
});

describe("describeTokenReach", () => {
  test("says what it found and what it does", () => {
    expect(describeTokenReach({ token: "github_pat_aohu", itemCount: 18 })).toBe(`${MASK}aohu · 18 items · reads your work`);
  });

  test("counts one item in the singular", () => {
    expect(describeTokenReach({ token: "xxxxaohu", itemCount: 1 })).toContain("1 item ·");
  });

  // An empty token is not broken. An organisation's token before its owner
  // approves it finds nothing, so the sentence reads as a fact, not a fault.
  test("says plainly when it found nothing", () => {
    expect(describeTokenReach({ token: "xxxxaohu", itemCount: 0 })).toContain("no work found");
  });

  test("never throws, whatever it is handed", () => {
    expect(typeof describeTokenReach()).toBe("string");
    expect(typeof describeTokenReach({})).toBe("string");
  });
});

// A token whose read failed must say so on the board. Read as "nothing found",
// it told the reader nothing was assigned to them, which was a wrong answer
// to a refused or expired token (ADR 0007).
describe("failedReads", () => {
  const tokens = [
    { id: "a", name: "Personal", token: "x" },
    { id: "b", name: "", token: "y" },
  ];

  test("names each token whose own read failed, with GitHub's reason", () => {
    const checks = {
      a: [{ id: "identity", ok: false, detail: "GitHub rejected the token." }],
      b: [
        { id: "identity", ok: true, detail: "Signed in as me." },
        { id: "issues", ok: true, detail: "" },
      ],
    };
    expect(failedReads(tokens, checks)).toEqual([{ entry: tokens[0], index: 0, detail: "GitHub rejected the token." }]);
  });

  test("a failed work read counts too", () => {
    const checks = { b: [{ id: "identity", ok: true }, { id: "issues", ok: false, detail: "No access." }] };
    expect(failedReads(tokens, checks).map((one) => one.index)).toEqual([1]);
  });

  // The reviews and the checks are extras: a token that cannot read them still
  // reads the board.
  test("a failed extra is not a failed read", () => {
    const checks = { a: [{ id: "identity", ok: true }, { id: "issues", ok: true }, { id: "reviews", ok: false }] };
    expect(failedReads(tokens, checks)).toEqual([]);
  });

  test("never throws, whatever it is handed", () => {
    expect(failedReads(null, null)).toEqual([]);
    expect(failedReads(tokens, { a: "nonsense" })).toEqual([]);
  });
});

// The reader cannot tell two tokens apart from their names alone. Where each
// one found work is the one fact the board knows about its reach, so it gets
// a line of its own (ADR 0007).
describe("describeTokenFound", () => {
  test("names every owner the token found work in", () => {
    expect(describeTokenFound({ owners: ["Galtea-AI"] })).toBe("Found work in Galtea-AI");
    expect(describeTokenFound({ owners: ["Galtea-AI", "guplem"] })).toBe("Found work in Galtea-AI and guplem");
    expect(describeTokenFound({ owners: ["a", "b", "c"] })).toBe("Found work in a, b and c");
  });

  test("says so when the token found no work, or has not read yet", () => {
    expect(describeTokenFound({ owners: [] })).toBe("Found no work yet");
    expect(describeTokenFound(null)).toBe("Found no work yet");
  });
});

// A row that asks the reader to change the token on GitHub carries the link
// to GitHub's token page, so nobody has to look for it.
describe("offersTokenSettings", () => {
  test("a failed row and an optional permission left out offer the link", () => {
    expect(offersTokenSettings({ ok: false })).toBe(true);
    expect(offersTokenSettings({ ok: false, skipped: true })).toBe(true);
  });

  test("a passed row, or one still asking, does not", () => {
    expect(offersTokenSettings({ ok: true })).toBe(false);
    expect(offersTokenSettings({ ok: null })).toBe(false);
    expect(offersTokenSettings(null)).toBe(false);
  });
});

// A scheduled read proves only what it needed, so its row can say "nothing was
// asked" about a permission that Settings proved a minute ago (ADR 0005).
describe("keepProvedRows", () => {
  const row = (id, ok, detail = "") => ({ id, label: id, ok, detail });

  test("a row that asked nothing keeps the earlier answer", () => {
    const before = { t1: [row("identity", true), row("checks", true, "Read the runs.")] };
    const after = { t1: [row("identity", true), row("checks", null, "Nothing was asked.")] };
    expect(keepProvedRows(before, after).t1[1]).toEqual(row("checks", true, "Read the runs."));
  });

  test("a row with an answer replaces the earlier one", () => {
    const before = { t1: [row("identity", true)] };
    const after = { t1: [row("identity", false, "Bad credentials.")] };
    expect(keepProvedRows(before, after)).toEqual(after);
  });

  test("with nothing earlier, the rows come back as they are", () => {
    const after = { t1: [row("checks", null)] };
    expect(keepProvedRows({}, after)).toEqual(after);
    expect(keepProvedRows(null, after)).toEqual(after);
    expect(keepProvedRows({ t1: [row("checks", null, "")], gone: [row("checks", true)] }, after)).toEqual(after);
  });
});
