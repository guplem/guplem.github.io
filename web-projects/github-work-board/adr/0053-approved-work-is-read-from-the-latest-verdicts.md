# ADR 0053: Approved work is read from the latest verdicts, and the review row can hide it

## Context

The review row lists the pull requests that wait on the reader's review
(ADR 0013). A pull request that another reviewer already approved may wait less
than one that nobody has read. The "+N" mark on a review card names the other
people in the review (ADR 0028), but the reader had to open its tooltip to see
an approval. No control could hide approved work, either.

GitHub keeps an approval after the author asks the same reviewer to look again.
`reviewRequests` then holds that reviewer again, so `people.reviewPeople` reads
them as asked, while the approval still counts on GitHub.

## Decision

- **`approvedBy` is every login whose latest verdict in
  `latestOpinionatedReviews` is an approval.** `relationships.approverLogins`
  reads it, and `applyPullRequestState` copies it to the item. It counts an
  approver who was asked to look again, the same rule as `approvals` (ADR 0011).
  The query does not change.
- **The "+N" mark in the review row wears a green check** when `approvedBy`
  holds a login other than the reader's (`people.othersApproved`). The reader's
  own approval does not count: the mark is about the others. On the board the
  mark names assignees, so it wears no check there.
- **The tooltip says "approved, and was asked to look again"** for a person
  with an approval and a new request (`approvedBefore` on the person), so the
  check and the tooltip never disagree.
- **A second switch in the review row's heading, `filters.REVIEW_APPROVAL_FILTERS`**:
  `all`, `not-mine` (hide what the reader approved) and `none` (hide what
  anybody approved). It sits beside the draft switch, narrows the review row
  only, and stays out of `boardFilterCount` (ADR 0049).
- **The choice travels in the link as `approved=`.** The parameter name and the
  ids are permanent.

## Consequences

- A stale approval hides a card under `none` and `not-mine`. That matches
  GitHub, which still counts the approval, but a reader who must look again
  after a push sees the card only under `all`.
- The find box skips the switch, like every other review row filter (ADR 0038).
