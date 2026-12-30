# ADR 0055: The board sorts by an issue field, in groups laid over the smart order

## Context

The reader sets a priority on each issue as an issue field, and wants to work
through the board by it. ADR 0047 shows the fields and filters by them, and left
the sort for later because an order id is permanent and a field name is not.

Four things make this more than one comparison:

- GitHub sends the option that is set on an issue. It does not send the order the
  organisation put the options in, and by alphabet "Low" comes before "Urgent".
- A pull request has no issue fields.
- The issue behind a pull request in the review row is usually somebody else's,
  so the board never read it.
- A plain sort by priority leaves twenty "Medium" cards in no useful order.

## Decision

**One order, "By field", with the id `field`.** The field travels beside it in
the link as `by=Priority`, and `reversed=1` turns it round. Both are written only
while that order is in force. So no order id depends on a field's name.

**It is a grouping over the smart order.** The smart passes run whole, then
`fieldSort.groupByField` gathers the cards by value and keeps their order inside
each one. It runs last, on the columns and on the review row. `usesSmartOrder`
is the one guard for both orders.

**Work without the field goes last, in both directions.** Reversing asks for
"least urgent first", not for "unset first".

**The reader puts the values in order, and the order is saved in `board.json`**,
in the record map `fieldOrders`, one record per field name. It says what the
words mean to the reader, so it is data and follows them to every machine. The
link carries only the view. Until they set one, the board reads the usual words
of a scale (urgent, high, medium, low) most urgent first, and any other words by
alphabet. A value that appears later goes beside its neighbour in that first
order, not at the end.

**Numbers and dates have an order already**, so they get no arrows.

**A pull request reads the fields of the issues it closes.** With two issues it
takes the value that reads first. An issue the board does not hold is read with
one REST call, using the token that read the pull request. That happens only in
this order, after the board is drawn, for at most 50 issues in a pass, and each
answer is kept for five minutes. A press on the refresh button asks again.

## Consequences

**A stack can be split** between two values. The smart order never does that
(ADR 0016). The reader asked for the groups by name, and the badge on each card
still says the merge order.

**The marks "high priority" and "not a priority" move a card inside its group**,
not across groups.

**"Done" keeps its own order**, newest first, as in every order (ADR 0017).

**The review row can settle a moment after the board is drawn**, the first time
this order is used, when the answers about the linked issues arrive.

**Two devices that both reorder the same field keep the later order**, because
one field is one record.

**Rejected: the fields inside the relationship query.** Every reader would pay
for them on every refresh, in every order. **Rejected: the list of options from
the organisation's own endpoint.** It carries the real order, and it needs a
permission every reader would have to add.
