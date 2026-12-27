# Testing report

27 December 2026. `npm test` runs everything except the load test (`LOAD=1 npx vitest run load`).

| Area | How it was checked |
|---|---|
| Standard rules | Published move counts, plus castling, en passant, promotion and every kind of draw |
| Server's copy of the rules | Same position and result as the full version after every move of 10 random games |
| Mini Chess rules | Every legal move and result matched Fairy-Stockfish through 400 random games |
| Mini Chess levels | Medium beat Easy 92%. Hard scored 39 of 45 against Medium, at 0.2 s a move |
| Online play | Real connections to a local server: joining, illegal and out-of-turn moves, draws, lost connections, rematches, flooding |
| Accounts and ratings | Sign-in, attempt limits, rated-game rules, leaderboards, deletion. Google and Brevo were stand-ins |
| Points | Earned amounts, the daily limit, made-up and repeated games refused. In a browser with a local server: a guest's online win, then signing in, then a computer win |
| Lessons | Every step can be finished by legal moves, and wrong moves are refused |
| Puzzles | Each has legal moves and the promised result. Every mate has exactly one right first move, worked out without the engine |
| Hints and review | With the real engine: a losing move, a queen given away and a missed checkmate are all caught. In a browser: a hint, a lost game and its review |
| 3D board | Every square and piece can be tapped, from both sides, at both sizes; checked by calculation and by playing |
| Sounds | Rules for which sound plays; in a browser, each one was confirmed to start. Vibration can't be checked there |
| Screens | Played through in a browser, online play with two separate players; also at 360 by 640 |
| Phone | Playing the computer, before and after the redesign, on one Android 14 phone through Expo Go |
| Builds | Android bundle exports (3.1 MB of code); the server deploys |
| Live server | 10 full games at once from one PC: illegal move, a pause, a dropped connection, resignation |

## Measured

- **Load:** 100 online games at once, 4,000 moves, on one PC that ran both the players and the server.
  Every game finished. Half the moves arrived within 0.5 s and 95% within 0.72 s. This shows nothing
  breaks; it doesn't predict speed on Cloudflare.
- **Live server:** half the moves reached the opponent within 81 ms and 95% within 102 ms. The first move
  after 15 quiet seconds took the same. For about a minute after the first deployment some requests failed.
- **Long games:** the server used to replay the whole game when a room woke, 38 ms at 200 moves and
  102 ms at 400, over the free plan's 10 ms limit. It now loads the current position instead; a test
  keeps that under 5 ms.
- **Leaderboards** with 100,000 made-up players: Nearby fell from 128 ms to under 1 ms, and reads only
  players in the area.

## Not tested

- Accounts, ratings and leaderboards on the live server, as no sign-in method is set up there yet
- Real email and real Google sign-in
- Two physical phones, mobile data, and switching between Wi-Fi and mobile data
- On a phone: lessons, puzzles, hints and game review (including how long a review takes), the checkmate animation, the new check and checkmate sounds and vibration, points, the
  location button and sharing an invitation
- iPhone, slower phones, airplane mode, the Maximum level on a phone, and screen readers
- An installed build. Only Expo Go was used
