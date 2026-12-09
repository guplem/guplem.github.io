# ADR 0054: An issue and its pull request pass the filters together

## Context

The board nests a pull request inside the card of the issue it closes
(ADR 0016). The issue says what to build, and the pull request builds it. They
are one piece of work.

The filters ran before that nesting, one item at a time. The halves of a pair
rarely carry the same facts. The issue is in a GitHub project and the pull
request is not, or the pull request carries a label and the issue does not. A
reader who chose the project saw the issue cards empty: the pull request that
does the work, its review and its checks were gone. A reader who chose the
label saw the pull request alone, without the issue that explains it.

## Decision

**When either half of a pair passes the filters, both are shown, and they nest
in one card as usual.**

- `relationships.withLinkedWork` puts the other half back. It reads a pair from
  the pull request's `closes`, the same rule `groupByLinkedIssue` reads, so the
  two never disagree on what a pair is.
- **One step only.** A pull request that closes two issues comes back with
  either one, but it does not bring the second issue along. Otherwise one pull
  request would carry an issue past every filter that the issue fails.
- **The kind switch runs after the pairing.** It says which cards to draw, not
  which work to look at. "Pull requests" never brings an issue card back, and
  "Issues" never brings a pull request back.
- **The reviewer filter pairs too.** It runs before the pairing, like every
  menu in the bar.
- `filters.filterBoardItems` holds the whole order: the menus, then the
  reviewer filter, then the pairing, then the kind switch. `app.js` calls it
  once.

## Consequences

- A filter can show an item that does not match it. That item is always inside
  a card whose other half does, so the reader can see why it is there.
- The card count on each menu option (`matches`) still counts the items that
  match the option. The board can show more than that count, by the partners.
- The review row is not changed. It holds pull requests alone (ADR 0013).
- **Rejected: copying the facts of one half onto the other** (the issue's
  projects onto its pull request, for example). It would make every filter
  menu and every pill tell a story GitHub does not, and each new filter would
  need its own copy rule.
