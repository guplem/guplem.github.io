import { describe, expect, test } from "bun:test";
import { readAnswer, readGraphAnswer } from "./gatewayAnswer.js";

describe("one answer from GitHub", () => {
  test("an answer that arrived whole is handed over", () => {
    expect(readAnswer({ ok: true, status: 200 }, [1], "x")).toEqual({ ok: true, data: [1] });
  });

  test("a refusal carries GitHub's words and the permission", () => {
    expect(readAnswer({ ok: false, status: 403, statusText: "Forbidden" }, { message: "No" }, "Issues")).toEqual({
      ok: false,
      status: 403,
      message: "No",
      need: "Issues",
    });
    expect(readAnswer({ ok: false, status: 500, statusText: "Oops" }, null, "").message).toBe("Oops");
  });

  // A connection that drops halfway sends a 200 and half a body. Read as
  // "ok, with nothing in it", it emptied the board without a word.
  test("a good status with an unreadable body is a call that did not complete", () => {
    expect(readAnswer({ ok: true, status: 200 }, null, "Issues")).toMatchObject({ ok: false, status: 0, need: "Issues" });
  });
});

describe("one answer from GraphQL, which says 200 even when it fails", () => {
  const ok = (data) => ({ ok: true, data });

  test("a partial answer keeps the nodes that came back", () => {
    const partial = ok({ data: { nodes: [null, { id: "a" }] }, errors: [{ message: "one failed" }] });
    expect(readGraphAnswer(partial, "Issues")).toBe(partial);
  });

  // GraphQL answers a spent rate limit with 200, no data and one error. Read
  // as "no links", every card lost its pull request and moved column.
  test("no data and a rate limit is a rate limit", () => {
    const said = readGraphAnswer(ok({ data: null, errors: [{ type: "RATE_LIMITED", message: "API rate limit exceeded" }] }), "Issues");
    expect(said).toMatchObject({ ok: false, status: 403, need: "Issues" });
    expect(said.message).toMatch(/rate limit/i);
  });

  test("no data for any other reason is a failure on GitHub's side", () => {
    expect(readGraphAnswer(ok({ errors: [{ message: "Something went wrong" }] }), "")).toMatchObject({
      ok: false,
      status: 502,
      message: "Something went wrong",
    });
    expect(readGraphAnswer(ok({}), "").ok).toBe(false);
  });

  // A token without the optional projects permission is not broken (ADR 0051).
  test("a refused permission is left for the module that reads it", () => {
    const refused = ok({ data: null, errors: [{ type: "FORBIDDEN", message: "Resource not accessible" }] });
    expect(readGraphAnswer(refused, "")).toBe(refused);
  });

  test("a call that failed stays as it was", () => {
    const failed = { ok: false, status: 401, message: "Bad credentials", need: "" };
    expect(readGraphAnswer(failed, "")).toBe(failed);
  });
});
