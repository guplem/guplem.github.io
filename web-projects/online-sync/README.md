# online-sync

A shared module that lets web-projects play in real time between devices, from
a static site, **with nothing to host**. It is used by [Ghana Ludo](../ghana-ludo/).

## What it does

- **One link for everybody.** The host shows a link or a QR code. Every friend
  who opens it joins the table.
- **Comes back by itself.** After a lost connection or a reload, a player gets
  the same seat back with no new invite, as long as the host's page is open.
- **Connects the browsers directly** over WebRTC, the technology video calls use.
- **Keeps one true state.** The host's page holds the game and applies every
  move; the other pages send what they want to do and draw what comes back.
  Two devices can never disagree.
- **Keeps the screen on** while people play.
- **Works without the public brokers too.** Two people can connect by hand, with
  one link in each direction.

## Use it in a game

```js
// The host's page
const host = createHost({ app: "my-game", room: "Table 1", self, state, apply, admit, onChange: draw });
const room = openRoom({ app: "my-game", host });
const link = linkFor(location.href, "room", room.code);

// A guest's page, opened from that link
const { code } = readLink(location.hash);
const game = joinRoom({ app: "my-game", code, self, onChange: draw });
game.dispatch({ t: "roll" });
```

`apply(state, intent, playerId)` holds the rules of the game, and `admit(state, player)`
gives a player a seat. [`AGENTS.md`](AGENTS.md) has the full checklist.

## Limits

- The devices find each other through free public MQTT brokers (small message
  servers). They carry only encrypted connection details, never a move. They
  promise nothing, so the module uses three at once.
- There is no relay server (TURN). Some mobile networks block direct
  connections. The same Wi-Fi usually helps.
- Google's public STUN servers tell each device its own internet address.
  They never see a message.
- The host's page must stay open: it holds the game.

## Tests

```bash
bun test web-projects/online-sync
```

`peer.js` needs a real browser, so it is checked by connecting two browser
profiles, not by Bun.
