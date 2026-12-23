# web-projects/online-sync/AGENTS.md

> **SCOPE:** These rules apply to `web-projects/online-sync/` and to every project that imports it. Root ADR 0017 records why the module exists and why it is shaped this way.

`online-sync/` is a shared module for real-time play between browsers on a static site. There is nothing to host. Three parts do the work:

- **Meeting point.** Two browsers must swap connection details once. Free public MQTT brokers (small message servers that other people run) carry that swap, encrypted with a key from the link.
- **Transport.** The browsers then talk directly over a WebRTC data channel.
- **Authority.** One page, the **host**, holds the only true state. Guests send **intents**. The host runs the game's reducer and sends the new state with a version number.

`ghana-ludo/` is the reference adopter. Read its `app.js` to see the whole flow in one file.

## Module map

| File | Job | Tested |
|---|---|---|
| `room.js` | `openRoom` (host) and `joinRoom` (guest): one code for the whole table, and automatic reconnects. **Start here.** | `room.test.js` |
| `meetingPoint.js` | The encrypted message exchange over every broker in `DEFAULT_BROKERS`. Makes the room codes. | `meetingPoint.test.js` |
| `mqtt.js` | A minimal MQTT 3.1.1 client over WebSocket. | `mqtt.test.js` |
| `wakeLock.js` | `keepAwake()` keeps the screen on. `room.js` calls it. | `wakeLock.test.js` |
| `fakes.js` | Brokers and peers in memory, for the tests only. | |
| `signal.js` | Packs a session description into a short base64url code and writes a full description back from it. Builds and reads `#room=` / `#join=` / `#answer=` links. | `signal.test.js` |
| `link.js` | Wraps a data channel as a **link**: JSON messages, a heartbeat, status `live` / `quiet` / `closed`. `loopbackPair()` gives two joined links in memory. | `link.test.js` |
| `session.js` | `createHost` / `createGuest`: handshake, admission, intents, versioned state, presence, reconnect, restore. Talks only to links. | `session.test.js` |
| `peer.js` | `createInvite` / `answerInvite`: the only WebRTC code. Gathers every candidate before it returns a code. | By a two-browser run, not by Bun |
| `relay.js` | For a pairing by hand: passes an answer from the tab the camera opened to the tab that holds the table (BroadcastChannel, then localStorage). | `relay.test.js` |
| `qr.js` | QR encoder, byte mode, levels L and M. | `qr.test.js`, pinned to `qr.fixtures.json` |
| `pairingPanel.js` + `.css` | The room card (host), and the invite and answer cards for a pairing by hand. Words come in through `labels`. | DOM, exempt |

## Rules

- **Change the state only on the host.** A guest never edits its copy; it calls `guest.dispatch(intent)`.
- **Write the game's reducer as `apply(state, intent, playerId)`.** Return the new state, or `null` to reject. The host gives it a copy, so a reducer may mutate its argument.
- **Take the sender from the link, never from the message.** `session.js` passes the link's player id to `apply`. Never read a player id out of an intent.
- **Seat players in `admit(state, player)`.** Return `{ state }` or `{ refuse: reason }`. A returning player (same id) passes through `admit` again, so keep their seat.
- **Drive computer players and timed moves with `host.update(fn)`,** outside the reducer. No link speaks for a bot.
- **Keep WebRTC in `peer.js` and drawing in `pairingPanel.js`.** The other files take their browser parts as options, so Bun can test them.
- **Send only connection details through the meeting point.** Never send game messages through a public broker.
- **Mark a silent peer `quiet`, never `closed`.** A locked phone often keeps its channel. Closing costs the players a reconnect.
- **Keep the protocol additive.** Add message types; never change the meaning of an existing one. Raise `PROTOCOL` in `session.js` only for a breaking change.

## Adopting the module in a project (the checklist)

1. Write the shared state as one JSON value, and a pure reducer and `admit` for it, test-first.
2. On the host: create `host = createHost({ app, room, self, state, apply, admit, onChange })` from `session.js`.
3. When the host invites somebody: call `room = openRoom({ app, host })`. Show `linkFor(location.href, "room", room.code)` with `renderRoomCard`.
4. On a page opened with `#room=`: read the code with `readLink(location.hash)` and call `joinRoom({ app, code, self, onChange, onRefuse, onClose })`. Draw what `onChange` brings, and send moves with `dispatch(intent)`.
5. Show `status` and `trouble` from `onChange` to the player. The room keeps trying meanwhile.
6. Keep one player id per browser in `localStorage`. Keep the host's state, version and `room.code` there too, and pass them back after a reload: the old link then still works.
7. Link `../online-sync/pairingPanel.css` in `index.html`. Set the `--os-*-color` custom properties to match the project.
8. Offer the pairing by hand as a fallback. See `openInvite`, `readAnswer` and `joinWith` in `ghana-ludo/app.js`.
9. Test the full path in two separate browser profiles before you ship. Bun cannot run `peer.js`.

## Gotchas

- **The newest page wins a seat.** `joinRoom` takes over the seat of the same player id, and the older page closes with `"replaced"`. So two guest tabs in one browser are one player. Use two browser profiles to test two guests.
- **Two pages must not host one room.** Both would answer the knocks. `claimTable` in `ghana-ludo/app.js` closes the older tab.
- **Wait about 300 ms between `host.close()` and leaving the page.** The page cuts off the goodbye otherwise, and the guests keep trying to reconnect.
- **`crypto.subtle` needs HTTPS or `localhost`.** A room does not open on a plain `http://192.168...` address.
- **The `app` string must match on both sides.** The host refuses a guest from another app with the reason `"app"`.
- **A code carries UDP candidates only, and at most eight.** TCP candidates are dropped on purpose.
- **There is no TURN relay.** Some mobile networks block direct connections, and then the pair cannot connect. Tell the players to join the same Wi-Fi.
- **The relay works only when the camera opens links in the browser that holds the table.** Always offer the paste box too.
- **The first state after a `welcome` wins, even with a lower version.** A host that restarted counts from zero. Later states never step backwards.
- **`qr.fixtures.json` comes from the Python `qrcode` library.** Do not regenerate it with segno. Segno adds a zero byte after the terminator, so its matrices differ.
