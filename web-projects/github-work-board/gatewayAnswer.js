// Whether an answer from GitHub is really an answer.
//
// `gateway.js` sends the calls; this file reads what comes back into the one
// shape every caller knows: `{ ok: true, data }`, or
// `{ ok: false, status, message, need }`. Two answers look good and are not,
// and each one used to empty part of the board without a word:
//
// 1. **A 200 whose body was cut off.** The connection dropped halfway, so there
//    is no answer. It reads as a call that did not complete (status 0).
// 2. **A GraphQL 200 with no data in it.** GraphQL reports a spent rate limit
//    that way. A partial answer is different: the nodes that came back count.

import { isRefusal } from "./projects.js";

/**
 * One HTTP answer.
 *
 * @param response `{ ok, status, statusText }`
 * @param payload the parsed body, or null when it could not be read
 * @param need the permission the call required
 */
export function readAnswer(response, payload, need) {
  if (!response.ok) {
    const message = typeof payload?.message === "string" ? payload.message : response.statusText;
    return { ok: false, status: response.status, message, need };
  }
  if (payload === null) return { ok: false, status: 0, message: "The answer was cut short.", need };
  return { ok: true, data: payload };
}

/**
 * One GraphQL answer, after `readAnswer`. No data at all is a failure, unless
 * GitHub refused a permission: `projects.js` reads that one itself (ADR 0051).
 */
export function readGraphAnswer(answer, need) {
  if (!answer.ok || Array.isArray(answer.data?.data?.nodes)) return answer;
  const errors = Array.isArray(answer.data?.errors) ? answer.data.errors : [];
  if (errors.some(isRefusal)) return answer;
  const message = errors.find((one) => typeof one?.message === "string")?.message ?? "It sent no data.";
  const limited = errors.some((one) => one?.type === "RATE_LIMITED" || /rate limit/i.test(one?.message ?? ""));
  return limited
    ? { ok: false, status: 403, message: "API rate limit exceeded", need }
    : { ok: false, status: 502, message, need };
}
