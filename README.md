# Chess

A lightweight chess app for Android and iOS. Offline play runs entirely on the device.

## Status

| Phase | State |
|---|---|
| 2. Board, rules, offline computer play | Done; airplane mode and Maximum level still to check on a phone |
| 3. Two players on one device | Done; not yet tried on a phone |
| 4. Online play | Not started |
| 5. Accounts, ratings, leaderboard | Not started |
| 6. Mini Chess | Not started |
| 7. Hardening and release | Not started |

## Layout

- `packages/chess-core`: chess rules and game state, with no UI. The server will use it too.
- `apps/mobile`: the Expo app.
  - `src/app`: screens (Expo Router)
  - `src/engine`: Stockfish connection and difficulty levels
  - `src/game`: game modes, and piece tracking for animation
  - `assets/engine/engine.html`: generated page holding Stockfish

## Running it

Needs Node 22 or later.

```
npm install
npm run web        # in a browser, for development
npm run mobile     # shows a QR code for a phone
npm test
npm run typecheck
```

No environment variables are needed yet.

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

## Licences

Stockfish is GPL-3.0, which affects how this app can be distributed. See
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Settle this before any public release.
