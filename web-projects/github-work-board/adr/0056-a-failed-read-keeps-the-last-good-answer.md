# ADR 0056: A failed read keeps the last good answer

## Context

The board asks GitHub again on a schedule, and the moment that a hidden tab
comes back into view (ADR 0025). A laptop that wakes up often asks before its
connection is back. That read answered nothing, and the board replaced its good
answer with nothing: every card left, the tab lost its number, and the button
still said "Refreshed just now". The next read brought it all back.

One part of a read can also fail alone. GraphQL answers 200 with no data when
its rate limit is spent. The board read that as "no links", so every card lost
its pull request and moved to another column. An answer that was cut off
halfway read as an empty list, with no message at all.

## Decision

**A part of a read that failed for a passing reason keeps the answer that the
same token gave last time.** `lastAnswers.keepLastAnswers` does it for each
token, before `connectAll` merges the tokens.

- **A passing reason** is one that ends with nothing changed by the reader: no
  connection, a rate limit, or a fault at GitHub (`isPassingFailure`).
- **A rejected token or a missing permission keeps nothing.** That token no
  longer reads the work, so its cards leave, as before.
- **The failure still shows.** The check rows always come from the new read, so
  the red callout names the token (ADR 0007). It also says that the cards are
  from the last read that worked. Old cards never pass for fresh ones.
- **Finished work is kept only for the same days.** The last column names its
  days (ADR 0034), so an answer about other days is wrong there.
- **"Refreshed ... ago" moves only when a token read its work**
  (`state.lastReadAt`). The schedule counts from the last try
  (`state.lastAskedAt`), or a board with no connection would ask every 5 seconds.
- **`gatewayAnswer.js` decides what counts as an answer.** A 200 with an
  unreadable body is a call that did not complete. A GraphQL 200 with no data is
  a failure. A partial GraphQL answer still counts, and a refused permission is
  left to `projects.js` (ADR 0051).

The answers live in memory only. They are GitHub's data, and a reload asks again.

## Consequences

- A lost connection changes nothing on the board except one red callout.
- A card can be out of date while the callout shows. That is the trade: a card
  that is a minute old helps more than an empty board.
- A first read that fails has nothing to keep, so that board is still empty and
  says why.
- A new call in `inspectToken` needs a name in `READ_PARTS`, a `lose(...)` line,
  and a line in `keepLastAnswers`. Without them, its part empties on a failure.
