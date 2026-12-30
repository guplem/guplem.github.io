import { describe, expect, test } from "bun:test";
import { isPassingFailure, keepLastAnswers } from "./lastAnswers.js";

describe("which failures pass on their own", () => {
  test("a lost connection, a rate limit and a fault at GitHub do", () => {
    for (const one of [
      { ok: false, status: 0 },
      { ok: false, status: 429 },
      { ok: false, status: 500 },
      { ok: false, status: 503 },
      { ok: false, status: 403, message: "You have exceeded a secondary rate limit" },
    ]) expect(isPassingFailure(one)).toBe(true);
  });

  test("an expired token and a missing permission do not, and an answer is no failure", () => {
    expect(isPassingFailure({ ok: false, status: 401 })).toBe(false);
    expect(isPassingFailure({ ok: false, status: 403, message: "Resource not accessible" })).toBe(false);
    expect(isPassingFailure({ ok: false, status: 404 })).toBe(false);
    expect(isPassingFailure({ ok: true, data: [] })).toBe(false);
    expect(isPassingFailure(null)).toBe(false);
  });
});

const days = { since: "2026-01-01T00:00:00.000Z", until: "2026-01-02T00:00:00.000Z" };
const good = {
  entry: { id: "t", name: "", owners: ["acme"], itemCount: 2 },
  login: "sam",
  raw: ["one", "two"],
  finishedRaw: ["done"],
  days,
  reviews: ["review"],
  links: { a: 1 },
  projects: { a: 2 },
  approval: null,
  rows: ["good rows"],
  lost: [],
};
const empty = {
  entry: { id: "t", name: "", owners: [], itemCount: 0 },
  login: "",
  raw: [],
  finishedRaw: [],
  days,
  reviews: [],
  links: {},
  projects: {},
  approval: null,
  rows: ["bad rows"],
};
const everything = ["identity", "work", "finished", "reviews", "links", "projects"];

describe("a read that failed for a passing reason keeps the last answer (ADR 0056)", () => {
  test("a read that lost nothing is untouched", () => {
    expect(keepLastAnswers(good, { ...good, raw: ["other"] })).toBe(good);
  });

  // One lost connection emptied the whole board until the next good read.
  test("a lost connection keeps the cards and still reports the failure", () => {
    const kept = keepLastAnswers({ ...empty, lost: everything }, good);
    expect(kept).toMatchObject({
      login: "sam",
      raw: ["one", "two"],
      finishedRaw: ["done"],
      reviews: ["review"],
      links: { a: 1 },
      projects: { a: 2 },
      rows: ["bad rows"],
    });
    expect(kept.entry).toMatchObject({ owners: ["acme"], itemCount: 2 });
  });

  test("only the part that was lost comes from the last read", () => {
    const kept = keepLastAnswers({ ...good, raw: ["new"], links: {}, lost: ["links"] }, good);
    expect(kept.raw).toEqual(["new"]);
    expect(kept.links).toEqual({ a: 1 });
  });

  // The last column names its days, so yesterday's answer must not fill it.
  test("finished work is kept only for the same days", () => {
    const tomorrow = { since: days.until, until: "2026-01-03T00:00:00.000Z" };
    expect(keepLastAnswers({ ...good, finishedRaw: [], days: tomorrow, lost: ["finished"] }, good).finishedRaw).toEqual([]);
  });

  test("with no earlier read, a lost read keeps what is saved about the token", () => {
    const saved = { id: "t", name: "", owners: ["acme"], itemCount: 7 };
    expect(keepLastAnswers({ ...empty, lost: everything }, undefined, saved).entry).toMatchObject({
      owners: ["acme"],
      itemCount: 7,
    });
  });

  test("a token GitHub rejected keeps nothing", () => {
    expect(keepLastAnswers({ ...empty, lost: [] }, good).raw).toEqual([]);
  });
});
