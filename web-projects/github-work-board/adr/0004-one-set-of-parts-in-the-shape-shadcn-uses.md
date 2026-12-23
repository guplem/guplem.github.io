# ADR 0004: One set of parts, in the shape shadcn/ui uses

## Context

The first version of this page had a stylesheet, not a design. Colours were
picked one at a time, sizes were whatever looked acceptable, and **no button had
a hover state**. A control that does not change under the pointer reads as dead,
and the reader has to click it to find out whether it is a button at all. Nothing
caught it, because visual work is exempt from the testing rule (root ADR 0012)
and "it renders" was the only bar it had to clear.

The owner of this site names shadcn/ui as the look they want. That library is
built for React and Tailwind, and this site has no build step (root ADR 0002) and
imports nothing from a CDN on a page holding a credential (ADR 0001). So the
library itself is not available here. Its **design language** is, and that is the
part that matters: it is a small, well-argued system rather than a set of
components.

## Decision

**Copy the system, not the code.** Three parts:

1. **Colour roles, held as bare HSL channels.** `--background`, `--foreground`,
   `--card`, `--muted`, `--accent`, `--primary`, `--secondary`, `--destructive`,
   `--border`, `--input`, `--ring`, each stored as `240 10% 3.9%` and always used
   as `hsl(var(--token))`. Nothing in the page names a colour directly. Dark mode
   redefines the same roles under `prefers-color-scheme` and changes no rule.
2. **One radius token and one shadow scale**, so every corner and every lift on
   the page came from the same decision.
3. **Five parts, and every screen is built from them**: `.button` with variants
   (`primary`, `outline`, `secondary`, `ghost`, `danger`), `.input`, `.card` with
   a header and a content area, `.badge` with variants, and `.tooltip`. A new
   screen composes these. It does not invent a sixth part without a reason.

   The tooltip is the one part added since, and the reason is written down: a
   `title` is the operating system's, so it cannot be themed, laid out, or
   given a line break worth the name, and one of the board's tooltips is a
   breakdown with a line per part of the board (ADR 0033).

**A grey ground, and white cards on it.** The page is a light grey and every
card, panel and control is the card colour, so a card reads as something that
sits on the board. The masthead is a bar of the card colour across the whole
window. In dark mode the same roles hold: a near-black ground, and cards one
step lighter.

**What floats over the page shares one shadow and one entrance.** A menu, a
tooltip, a dialog and the snackbar wear `--shadow-lg` and arrive with a short
fade and a small rise, about a sixth of a second. The motion only says "this
is new", in the place the reader already looks, and a reader who asked for less
motion gets none of it. A card lifts one pixel under the pointer, for the same
reason a button changes colour: it says the card is a thing the reader can act
on.

**The status line is a snackbar, and it confirms what the reader just did.**
What the board says about something the reader just did floats at the foot of
the window, where it is seen, and leaves on its own after `snackbarHoldMs`
(`messages.js`). It waits while the pointer rests on it. A line can carry one
press (`setStatus(text, { passing, action })`), such as the "Undo" on a removed
note. A line that is still true, such as a save that does not get through,
stays until it is replaced, or until its writer takes it back
(`clearStatus`). It
was a grey line above the columns, usually scrolled out of sight at the moment
it spoke.

Every action whose result is not plain at the pointer confirms itself there:
a copy (the menu closes, or only the button's word changes), a card moved or
marked (it can land out of sight), a token, a copy line or a note removed, a
note kept, an organisation saved. The words live in `messages.js`
(`copiedStatus` and the functions beside it). A copied token or backup is
never repeated in the line, because a token on screen is a token in a screen
share (ADR 0015). The snackbar sits outside every view in `index.html`, so it
speaks on Settings and the cleanup too; inside the board view it confirmed
those screens' actions on a hidden element. `invariants.test.js` pins that.
A change the reader sees happen under the pointer (a colour, a theme, a
switch) needs no line.

**Nothing appears out of nothing after a pause.** Every list the board is about
to fill draws a placeholder first, in the shape of what is coming and in as
close to the right number as the page can know. The number is what the board
held last time, kept in storage by `settings.js` and clamped by `skeletons.js`,
so a reader with eleven items sees eleven placeholders and the page barely moves
when the real eleven land. A spinner says "something is happening"; a
placeholder says "this is what is coming, and this is how much of it".
**A placeholder is the real part, in grey.** Each one is built from the same
element and classes as the part that replaces it, with words of about the right
length made unseen (`buildGhost` in `app.js`, `.skeleton-ghost` in
`style.css`). The page's own rules then size and place it, so it cannot drift
from the real part when that part changes. What the board knows before GitHub
answers is drawn for real: a column's name and colour, the review row's colour,
the words of the kind switch and "Everyone". Only what comes from GitHub is
grey. Besides the counts, the board remembers the shape of the last answer:
the names of the filter menus (so each grey button has its real width), the
names in the review row's switch, how many cards each column held and how many
of them carried labels or fields, and the height of the review row. A column
that was empty draws its dashed box. Measured on a desktop window, every part
above the columns now lands within 1 pixel of where the real one appears.

**Every part answers the pointer and the keyboard.** A hover state on every
button variant, a press state, a focus ring that stays readable on any surface,
a hover and a focus state on every text box, and a lift on an issue card. This is
the rule the first version broke, so `invariants.test.js` now guards it: it reads
`style.css`, finds every `.button-*` variant, and fails when one has no `:hover`.

## Consequences

**The bare-channel colour format is load-bearing and looks like a mistake.** A
token written as a finished colour (`#18181b`, or `hsl(240 6% 10%)`) breaks every
hover state on the page at once, because those states are built by taking an
alpha at the point of use: `hsl(var(--primary) / 0.88)`. There is no way to do
that with a finished colour. Anyone tidying the tokens into normal hex values
will break the design and the page will still load.

**The look is recognisably shadcn and is not shadcn.** No Tailwind, no React, no
Radix, so no dialogs, no popovers, and no component API. What this project gets
is the palette, the spacing, the radius, the focus ring and the button variants.
A feature that truly needs a dialog gets a hand-built one held to the same
system, or it gets designed differently.

**A placeholder that lies is worse than none.** The counts are remembered from
the last visit, so the first visit guesses, and a board that changed a lot
between visits still jumps. That is accepted: being close most of the time beats
being empty every time. A placeholder must never be reachable, so it takes no
pointer events and answers no hover. A grey part keeps the real part's
classes, so a rule that colours a badge or a label would show through; the
`.skeleton-ghost` rule uses `!important` on its colours for that reason. The
review row's height is read off the page, so it is saved only once the board is
on screen: behind the start-up screen it measures 0.

**Movement is the only thing a reader who asked for less of it loses.** The
placeholder stays; its sweep stops. A reader who turned motion down still needs
to see that something is loading.

**A test now touches the stylesheet.** It is a text search, so it is fragile in
the usual way: renaming a variant class silently stops that variant from being
checked. The trade is accepted. The alternative is the state this page shipped
in, where nothing noticed that no button reacted to anything.

**Rejected: copying shadcn's components by hand, one at a time.** It is a large
amount of markup for parts this page does not use yet. **Rejected: a CSS
framework from a CDN.** ADR 0001 rules out third-party script on this page, and
root ADR 0002 rules out a build step, which is how a CSS framework is normally
trimmed down. **Rejected: keeping the ad-hoc styles and only adding hover
states.** That fixes the symptom the owner saw and leaves the cause, which is
that there was no system to be consistent with.
