# Testing report

26 December 2026. `npm test` runs everything except the load test (`LOAD=1 npx vitest run load`).

| Area | How it was checked |
|---|---|
| Standard rules | Published move counts, plus castling, en passant, promotion and every kind of draw |
| Server's copy of the rules | Same position and result as the full version after every move of 10 random games |
| Mini Chess rules | Every legal move and result matched Fairy-Stockfish through 400 random games |
| Mini Chess levels | Medium beat Easy 92%. Hard scored 39 of 45 against Medium, at 0.2 s a move |
| Online play | Real connections to a local server and Postgres: joining, illegal and out-of-turn moves, draws, lost connections, rematches, flooding |
| Restarts and releases | A game carried on after the server restarted, and moved to a newer server running beside the old one |
| Accounts and ratings | Sign-in, attempt limits, rated-game rules, leaderboards, deletion. Google and Brevo were stand-ins |
| Screens | Played through in a browser, online play with two separate players; also at 360 by 640 |
| Phone | Playing the computer, on one Android 14 phone through Expo Go |
| Builds | Android bundle exports (3.1 MB of code); the server builds |

## Measured

- **Load:** 100 online games at once, 4,000 moves, on one PC that ran both the players and the server.
  Every game finished. Half the moves arrived within 0.57 s and 95% within 0.68 s. This shows nothing
  breaks; it doesn't predict speed once deployed.
- **Long games:** the server used to replay the whole game when a room woke, 38 ms at 200 moves and
  102 ms at 400. It now loads the current position instead; a test
  keeps that under 5 ms.
- **Leaderboards** with 100,000 made-up players: Nearby 8 ms, the biggest country 67 ms, World 18 ms.

## Not tested

- Anything deployed: Cloud Run, Neon, real email, real Google sign-in
- Several database connections working at once. The local test database handles one at a time, so check this
  on Neon after deploying
- Two physical phones, mobile data, and switching between Wi-Fi and mobile data
- On a phone: everything added since computer play, including the location button and sharing an invitation
- iPhone, slower phones, airplane mode, the Maximum level on a phone, and screen readers
- An installed build. Only Expo Go was used
