# Chess

A lightweight chess app for Android and iOS. Offline play runs entirely on the device.

## Status

| Phase | State |
|---|---|
| 2. Board, rules, offline computer play | Done; airplane mode and Maximum level still to check on a phone |
| 3. Two players on one device | Done; not yet tried on a phone |
| 4. Online play | Done locally; not yet deployed or tried between two phones |
| 5. Accounts, ratings, leaderboard | Not started |
| 6. Mini Chess | Not started |
| 7. Hardening and release | Not started |

## Layout

- `packages/chess-core`: chess rules and game state, with no UI, plus the messages the app
  and server exchange. Both use it, so the server checks every move with the same rules.
- `apps/mobile`: the Expo app.
  - `src/app`: screens (Expo Router)
  - `src/engine`: Stockfish connection and difficulty levels
  - `src/online`: connection to the server
  - `src/game`: game modes, and piece tracking for animation
  - `assets/engine/engine.html`: generated page holding Stockfish
- `apps/server`: the online server, a Cloudflare Worker with one Durable Object per room.

## Running it

Needs Node 22 or later.

```
npm install
npm run web        # in a browser, for development
npm run server     # online play, on port 8787
npm run mobile     # shows a QR code for a phone
npm test
npm run typecheck
```

In development the app looks for the server on the same computer, so a phone on the same Wi-Fi can
play online with no setup. Real builds need its address:

| Variable | Where | Meaning |
|---|---|---|
| `EXPO_PUBLIC_SERVER_URL` | app build | Server address, such as `https://chess-server.example.workers.dev` |

## How the computer opponent works

Stockfish "lite" runs as WebAssembly in a hidden WebView, so it needs no server and doesn't block
the app. Everything it needs is inside `engine.html`. After changing the `stockfish` version, run
`npm run build:engine -w mobile`.

Easier levels limit Stockfish's depth and sometimes choose a weaker move on purpose. The settings
are in `apps/mobile/src/engine/levels.ts`. They have not been measured against human ratings.

Checked on an Android 14 phone through Expo Go (26 December 2026):

| Measure | Result |
|---|---|
| Engine start | 2.4 to 2.7 s |
| Casual replies | 119 to 179 ms (6 moves) |
| Club player replies | 147 to 259 ms (12 moves, after the first) |

## How online play works

Creating a room gives a six-character code. The first friend to join takes the other seat. Each
device has a random secret key that proves which seat is its own; the server keeps only a hash of it.

The server owns the game. Clients send moves, the server checks them and sends the full game back to
both players, so the two boards can't drift apart. If a connection drops, the app reconnects, resends
any move that didn't arrive, and shows the current game.

Time limits are in `apps/server/wrangler.jsonc`: 2 hours for an unanswered invitation, 24 hours for
a game with no moves, 1 hour after a game ends, and 2 minutes before you can claim the win against an
opponent who left.

## Licences

Stockfish is GPL-3.0, which affects how this app can be distributed. See
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Settle this before any public release.
