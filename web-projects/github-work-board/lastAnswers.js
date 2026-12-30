// What the board keeps when a read fails for a reason that passes on its own.
//
// A laptop that wakes up asks GitHub before its connection is back. That read
// answers nothing, and "nothing" used to replace a good board: every card left,
// the tab lost its number, and the next minute brought it all back. So a part
// of a read that failed for a passing reason keeps the answer the same token
// gave last time (ADR 0056).
//
// A token that GitHub rejected, or that lost a permission, is another matter:
// it no longer reads that work, so nothing is kept for it.

/** The parts of one token's read, each of which can fail on its own. */
export const READ_PARTS = ["identity", "work", "finished", "reviews", "links", "projects"];

/** Whether a failed call can work again with nothing changed by the reader. */
export function isPassingFailure(answer) {
  if (!answer || answer.ok !== false) return false;
  const status = Number(answer.status) || 0;
  if (status === 0 || status === 429 || status >= 500) return true;
  return status === 403 && /rate limit/i.test(typeof answer.message === "string" ? answer.message : "");
}

/**
 * One token's read, with every part it lost filled in from its last read.
 *
 * The rows are never kept: they say what this read did, and the board shows
 * the failure from them.
 *
 * @param result what `inspectToken` returned; `lost` names the `READ_PARTS`
 *   that failed for a passing reason
 * @param last what this function returned for the same token last time
 * @param saved the saved token, for what it says when there is no last read
 */
export function keepLastAnswers(result, last, saved = result.entry) {
  const lost = new Set(Array.isArray(result.lost) ? result.lost : []);
  if (lost.size === 0) return result;
  const kept = { ...result };

  if (lost.has("identity") && last) kept.login = last.login;
  if (lost.has("work")) {
    const from = last?.entry ?? saved;
    kept.entry = { ...result.entry, owners: from.owners, itemCount: from.itemCount };
    if (last) {
      kept.raw = last.raw;
      kept.approval = last.approval;
    }
  }
  if (!last) return kept;

  // The last column names its days, so an answer about other days is wrong
  // there. Midnight changes the days too, even for "today" (ADR 0034).
  const sameDays = last.days?.since === result.days?.since && last.days?.until === result.days?.until;
  if (lost.has("finished") && sameDays) kept.finishedRaw = last.finishedRaw;
  if (lost.has("reviews")) kept.reviews = last.reviews;
  if (lost.has("links")) kept.links = last.links;
  if (lost.has("projects")) kept.projects = last.projects;
  return kept;
}
