# Ghana Ludo

Ludo the way it is played in Ghana: besides landing on a piece, you can knock
an opponent out backwards, sideways across a house, and inside their own house.
Play alone against bots, pass one phone round, or invite friends to their own
phones with one link.

## Features

- **The Ghanaian house rules.** Back kick, side kick (with the step back to
  line one up), home kick, and the walk back out of a raided house. The host
  can switch off each special kick, the three tries while nothing is out, the
  pile on your start field, and the safe start field.
- **Online with friends, one link.** The host shares one link or QR code, and
  every friend who opens it sits down. The phones then talk directly over
  WebRTC, through the shared [`online-sync`](../online-sync/) module. There is no
  account and no game server.
- **One true board.** The host's phone applies every move and rolls every die,
  so two phones can never disagree.
- **A lost connection heals by itself.** The seat waits, and the phone comes back
  to it. A host who reloads goes straight back to the table.
- **Bots and a shared phone.** Fill empty chairs with greedy bots, or add a
  second person who plays on the host's phone.
- **Pieces walk.** A six visibly walks six fields, and a back kick walks the
  wrong way.
- `#demo` opens the same round in progress every time.

## How to Run

Serve the repository with any HTTP server and open `web-projects/ghana-ludo/`:

```bash
python -m http.server 8000
```

Online play needs two devices, or two browser profiles, on a page served over
HTTPS or from `localhost`.

## Tests

```bash
bun test web-projects/ghana-ludo
```
