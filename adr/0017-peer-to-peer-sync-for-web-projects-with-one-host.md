# ADR 0017: Peer-to-peer sync for web-projects, with one link and one host

## Context

The site has no server (root ADR 0002), and GitHub Pages only serves files.
Games that people play together on their own devices still need one shared
state that every device sees at the same time.

taboo-game avoided the problem: every device computes the same state from a
shared seed, and the players advance the turns by hand (taboo-game ADR 0001).
That works when the whole state follows from a few numbers. It does not work
for a game where each move depends on a die and on a choice (Ludo).

We compared the options for moving messages between browsers:

1. **A hosted realtime service** (Firebase, Supabase, PartyKit). This is reliable, but
   it is a server and a database in all but name. It also puts a key in the page,
   and it adds a free-tier risk.
2. **WebRTC with a public meeting point.** Two browsers must swap connection
   details once before they can talk directly ("signalling"). Free public
   servers can carry that swap. Pairing needs one link, but it depends on
   servers that we do not control.
3. **WebRTC with manual signalling.** A person carries each connection
   description, as a link, a QR code or pasted text. There is no server at all.

The first version used option 3 alone. Each guest cost two links, one in each
direction. A phone that locked for about 20 seconds lost its connection, and
the players then had to repeat both links. That is too much work for a casual
game, so option 2 is now the main way in, and option 3 is the fallback.

We also compared two ways to keep the state consistent:

- **One authoritative host**: one page applies every move with the game's own
  rules, and the other pages only send intents.
- **CRDTs** (Yjs, Automerge): every page edits and the edits merge. A CRDT
  guarantees that the copies agree, not that the result is legal. So every
  page would still need to validate moves, and a turn-based game has almost no
  simultaneous edits to merge.

A star around one host also needs few connections: four players need three,
and a full mesh needs six.

## Decision

**Add the shared module `web-projects/online-sync/`, the third exception to the
self-contained rule, after the directory index (root ADR 0008) and
`cloud-storage/` (root ADR 0016).**

- **Transport: WebRTC data channels.** Google's public STUN servers tell each
  browser its own address. No game message passes through them.
- **Main way in: one link for the whole table (`room.js`).** The link carries a
  random room code in its fragment (`#room=`). The host waits at a meeting
  point, and each guest knocks there with a WebRTC offer. The same link serves
  every guest, and a guest who lost the connection uses it again by itself.
- **The meeting point is three public MQTT brokers at once (`meetingPoint.js`).**
  MQTT is a small publish-and-subscribe protocol. One working broker is enough.
  The topic is a hash of the room code, and AES-GCM encrypts each message with a
  key from the same code, so a broker cannot read or forge a message.
- **Fallback: manual signalling (`peer.js`, `pairingPanel.js`).** `signal.js` packs
  a session description into a code of about 125 characters, for `#join=` and
  `#answer=` links. It works when every broker is down.
- **The screen stays on during a game (`wakeLock.js`),** because a locked phone
  loses its connection.
- **Consistency: one authoritative host.** A game provides a pure reducer
  `apply(state, intent, playerId)` and an `admit(state, player)` hook.
  `session.js` sends every accepted change to every guest with a version number.
  The sender of an intent is the link it arrived on.
- **Layers:** `session.js` talks only to a small link interface (`link.js`), so a
  later transport can replace WebRTC without a change to the session or any game.
- `ghana-ludo/` is the first project to use the module. The owner decides after testing
  whether every new online game must use it.

**Rejected alternatives:**

- **A hosted realtime service.** It brings back an account, a key and a server that
  holds the game.
- **A TURN relay**, which forwards the traffic when a network blocks direct
  connections. It needs an account, and its key would be public in a static page.
- **A library for the meeting point** (Trystero, PeerJS). The part of MQTT that we
  need is about 200 lines, and a library adds a CDN dependency. Trystero's default
  network, Nostr, needs a signature scheme that browsers do not include.

## Consequences

- Online play works on a static site, with no account and nothing to host, and the
  moves stay between the players' devices.
- A game writes only its rules as a reducer. The module handles joining,
  reconnects, presence and restore, with tests.
- A reload on either side heals by itself, as long as the host's page is open.
- The brokers are test services and promise nothing. Three of them, and the
  manual fallback, cover an outage. When one closes for good, replace it in
  `DEFAULT_BROKERS`.
- A broker sees the players' IP addresses, message times and sizes, but no content.
- Anybody who has the link can join, so the link is the invitation.
- There is no TURN relay, so some networks cannot connect directly. The same
  Wi-Fi usually helps, except where the Wi-Fi keeps its devices apart.
- The host can cheat, because it rolls the dice. That is acceptable between friends.
- `peer.js` cannot run under Bun. It is checked by connecting two real browser
  profiles, and the rest of the module is unit-tested.
