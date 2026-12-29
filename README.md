# Chess Maddies

A lightweight chess app for Android and iOS. Offline play runs entirely on the device.

## Status

| Phase | State |
|---|---|
| 2. Board, rules, offline computer play | Done; airplane mode and Maximum level still to check on a phone |
| 3. Two players on one device | Done; not yet tried on a phone |
| 4. Online play | Live; not yet tried between two phones |
| 5. Accounts, ratings, leaderboard | Done locally; Google and email sign-in need your own keys |
| 6. Mini Chess | Done; not yet tried on a phone |
| Learning: lessons, puzzles, hints, game review | Done; not yet tried on a phone |
| 7. Hardening and release | Done locally; what's left needs you, see the release checklist |

## Documents

- [Setting up and deploying](docs/DEPLOY.md), including every setting
- [Testing report](docs/TESTING.md)
- [Monthly cost estimate](docs/COSTS.md)
- [Release checklist and known limits](docs/RELEASE.md)
- [Privacy policy](docs/PRIVACY-POLICY.md)
- [Play Store listing and graphics](docs/play-store/LISTING.md)

## Layout

- `packages/chess-core`: chess rules and game state, with no UI, plus the messages the app
  and server exchange. Both use it, so the server checks every move with the same rules.
- `packages/mini-chess`: Mini Chess rules and its built-in opponent, separate from standard chess.
- `apps/mobile`: the Expo app.
  - `src/app`: screens (Expo Router)
  - `src/engine`: Stockfish connection and difficulty levels
  - `src/learn`: lessons, puzzles and game review
  - `src/online`: connection to the server
  - `src/game`: game modes, and piece tracking for animation
  - `src/sound`: sounds and vibration
  - `art`: scripts that make the 3D pictures, icons and sounds
  - `assets/engine/engine.html`: generated page holding Stockfish
- `apps/server`: the online server, a Cloudflare Worker with one Durable Object per room.

## Running it

Needs Node 22 or later.

```
npm install
npm run web        # in a browser, for development
npm run server     # online play and accounts, on port 8787
npm run mobile     # shows a QR code for a phone
npm test
npm run typecheck
```

In development the app looks for the server on the same computer, so a phone on the same Wi-Fi can
play online with no setup. Real builds need its
address; see [docs/DEPLOY.md](docs/DEPLOY.md).

## The 3D board and the sounds

The board and pieces are real 3D models, rendered ahead of time into small pictures. The app stands
those pictures on a tilted board using the same perspective, so it needs no 3D engine and stays quick
on cheap phones. The camera can't be turned. Settings also has a flat board.

Everything in `assets/3d` and `assets/sounds` can be made again. This needs Python 3.11 and takes
about 25 minutes, and isn't part of building the app:

```
pip install "bpy==4.5.*" scipy scikit-image pillow --extra-index-url https://download.blender.org/pypi/
cd apps/mobile
python art/render.py
python art/make-icons.py <the knight.png that render.py wrote>
python art/make-sounds.py
```

`assets/3d/layout.json` tells the app where the squares are in the board pictures. `render.py` writes
it, so change the camera there and not in the app.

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

## Learning

All of it runs on the phone, with no server and nothing to pay for.

- **Lessons** (`src/learn/lessons.ts`): fifteen short lessons played on the board. Tests check that every step can be done.
- **Puzzles** (`src/learn/puzzles.json`): made by us from Stockfish playing itself, so there is no licence to follow.
  To make more, collect some, then pick the best:

  ```
  MAKE_PUZZLES=raw.jsonl MINUTES=10 npx vitest run make-puzzles
  PICK_PUZZLES=raw.jsonl npx vitest run make-puzzles
  ```

  Picking numbers the puzzles afresh, so people's solved ticks would then point at different ones.
- **Hints**: the computer's own best move. A game where one was used earns no points.
- **Game review**: checks every move of a finished standard game and marks the ones that cost the most.
  The limits are in `src/learn/review.ts`.

Lessons and puzzles don't earn points, because their answers are inside the app.

## Mini Chess

Gardner's 5 by 5 chess: normal pieces, single-step pawns, no castling or en passant. Stockfish can't
play it, so the app has its own small opponent in plain TypeScript. It shares a thread with the
screen, so it searches in short slices.

The rules are tested against Fairy-Stockfish (the `ffish` package): every legal move, notation and
result agreed through 400 random games. That package is GPL-3.0, only used in tests, and is not part
of the app.

## How online play works

Creating a room gives a six-character code. The first friend to join takes the other seat. Each
device has a random secret key that proves which seat is its own; the server keeps only a hash of it.

The server owns the game. Clients send moves, the server checks them and sends the full game back to
both players, so the two boards can't drift apart. If a connection drops, the app reconnects, resends
any move that didn't arrive, and shows the current game.

Time limits are in `apps/server/wrangler.jsonc`: 2 hours for an unanswered invitation, 24 hours for
a game with no moves, 1 hour after a game ends, and 2 minutes before you can claim the win against an
opponent who left.

## Points, accounts and leaderboards

Every finished game against the computer or online earns points, signed in or not, unless a hint was used
(`packages/chess-core/src/points.ts`):

| Game | Win | Draw |
|---|---|---|
| Computer | 10 for each level: 10 to 80, or 10 to 30 in Mini Chess | Half |
| Online | 50 | 25 |

Losses earn nothing and nothing is ever taken away. Two people sharing a phone don't earn points.

A guest's points move into their account when they sign in. Computer games wait on the phone and the
server replays each one before counting it. Online points are kept on the server for a year under a hash
of the phone's player key. The server can't tell whether the computer really played its side, so computer
games stop at 500 points a day.

Accounts are optional. Someone signs in with a code sent by email, or with Google. In development the
server prints codes in its log instead of sending them.

A game is rated when the creator chose Rated and both players are signed in. The server calculates
Elo from its own copy of the game: everyone starts at 1200, ratings move by up to 40 points a game for
the first 30 games and up to 20 after that. To make cheating harder, games under 5 moves each don't
count unless they end in checkmate, and only 3 games a day count between the same two people. Online
points follow the same two rules. Two friends determined to fake results with several accounts still
could. Games against the computer earn points but never change a rating.

The leaderboard ranks by points. It only shows people who joined it by choosing a city. That city is the only location
stored. "Use my approximate location" rounds the position to about 10 km on the phone, and the server
uses it once to suggest the nearest city. "Nearby" means your one-degree map square and the ones
around it, roughly 110 to 220 km in each direction.

## Names

Offensive names are refused, and players can report one from the leaderboard. Once three different players
have reported a name it is replaced with a random one, so nobody has to watch a queue
(`apps/server/src/accounts/names.ts`).

## Licences

This project is licensed under [GPL-3.0](LICENSE), as it includes Stockfish. The work of others is
listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The app links to this code under
Settings, Licences, so the code here must match each version that is released.
