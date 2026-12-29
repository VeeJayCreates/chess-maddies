# Google Play listing and Play Console answers

Package `com.chessmaddies.app`. Everything here matches what the app does; if the app changes, change this too.

## Create app

| Field | Value |
|---|---|
| App name | Chess Maddies: Offline Chess |
| Default language | English (India), en-IN |
| App or game | Game |
| Free or paid | Free |

## Main store listing

**App name** (30 at most)

```title
Chess Maddies: Offline Chess
```

**Short description** (80 at most)

```short
Play chess offline vs computer or 2 player. Learn with lessons & puzzles. No ads
```

**Full description** (4000 at most)

```full
Play chess offline against the computer, share one phone with a friend, or invite someone to an online game. Chess Maddies has a beautiful 3D chess board, step-by-step lessons for beginners and puzzles to sharpen your tactics. There are no ads, and you don't need an account to play.

PLAY CHESS OFFLINE
• Play against the computer with no internet: on a train, on a flight or anywhere the signal drops.
• 8 levels, from Beginner, who is just learning the moves, to Maximum, the full strength of the Stockfish chess engine.
• Ask for a hint when you are stuck, and carry on an unfinished game later.

2 PLAYER CHESS ON ONE PHONE
• Pass and play with a friend or family member on the same device.
• No sign-in and no internet needed.

PLAY ONLINE WITH FRIENDS
• Create a private game and share the invitation link or 6-character code.
• Your friend can join without an account.
• Sign in with Google if you want rated games, a rating and your game history.

LEARN CHESS FROM ZERO
• 15 short lessons you play on the board: how each piece moves, check, checkmate, castling, en passant, stalemate and good first moves.
• Made for complete beginners, and a quick refresher for anyone coming back to the game.

CHESS PUZZLES
• 116 puzzles that get harder as you go: checkmate in one, checkmate in two, and winning material.
• Stuck? A hint is always there.

REVIEW YOUR GAMES
• After a game, see which moves cost you the most and what the computer would have played.

MINI CHESS
• A quick 5 by 5 board with the same pieces, for when you only have a few minutes.

MAKE IT YOURS
• Switch between the 3D board and a classic flat board.
• 4 board colours and 3 piece sets.
• Turn sounds and vibration on or off.

POINTS AND LEADERBOARD
• Earn points for wins and draws against the computer and online.
• Join the leaderboard, if you like, to compare with players nearby, in your country and around the world.

PRIVATE BY DESIGN
• No ads and no trackers.
• Offline games stay on your phone.
• An account is optional, and you can delete it in the app at any time.

Chess Maddies is open source under the GPL-3.0 licence and uses the Stockfish chess engine.

Questions or ideas? Write to vishaljaiswal.info@gmail.com
```

| Graphic | File |
|---|---|
| Icon, 512 × 512 | `icon-512.png` |
| Feature graphic, 1024 × 500 | `feature-graphic.png` |
| Phone screenshots, 1080 × 1920 | `screenshots/`, in number order |

`node docs/play-store/make-graphics.mjs` makes them again from the real app; see the notes in that file.

**Store settings:** category **Board**. Tags: Chess, Board, Offline, Puzzle, whichever are offered.
Email `vishaljaiswal.info@gmail.com`. No phone number.

## Search terms

The title counts most, then the short description, then natural use in the full description. Google
rejects lists of keywords, and words such as "best", "free" or "#1" in the title.

| Search | Where it is used | Why |
|---|---|---|
| offline chess, chess offline | Title, short, full | What the app does best, and less contested than "chess" alone |
| chess vs computer, 2 player chess | Short, full | Said in most rival titles, so people clearly search for it |
| learn chess, chess for beginners | Short, full | The 15 lessons answer this search |
| chess puzzles | Short, full | A common second search |
| 3D chess, mini chess, chess with friends | Full | Narrower searches with fewer rivals |

These come from reading rival listings, as Google doesn't publish search volumes. After launch, Play Console,
Grow users, Store analysis shows the real searches. Change one thing at a time and leave it a few weeks.

What moves the ranking after launch: people who install and keep playing, honest ratings (never pay for or
write them), replies to reviews, few crashes, and regular updates.

## App content

| Section | Answer |
|---|---|
| Privacy policy | https://chess-server.ercess.workers.dev/privacy |
| App access | All functionality is available without special access. Sign-in is optional and works with any Google account |
| Ads | No |
| Target audience | 13 to 15, 16 to 17, 18 and over. Not designed to appeal to children |
| News, health, financial, government | No |
| Advertising ID | Not used |

### Content rating

Category: Game. Violence, fear, sexuality, language, drugs, gambling: No. Players can interact: **Yes** (online
games, and usernames others see; no chat). Shares the user's location with others: No. Digital purchases: No.

### Data safety

Collects data: Yes. Encrypted in transit: Yes. Account creation: OAuth (Google). Shared with others: none.
Deletion page: https://chess-server.ercess.workers.dev/delete-account

| Data | Required? | Purposes | Kept? |
|---|---|---|---|
| Email address | Optional | Account management | Yes |
| User IDs (Google account ID, username) | Optional | App functionality, account management | Yes |
| Approximate location | Optional | App functionality (leaderboard) | Yes: the chosen city |
| Other user-generated content (username) | Optional | App functionality | Yes |
| Other actions (moves, results, points) | Optional | App functionality | Yes |

## Release order

1. Internal testing, to check the Play-signed app, including Google sign-in. Play signs the app with its own
   certificate, so its SHA-1 needs an "Android" client in Google Cloud first (see [DEPLOY.md](../DEPLOY.md)).
2. Closed testing: at least 12 people who stay opted in for 14 days in a row. Google requires it for this account.
3. Apply for production on the Dashboard, and answer the questions about the test.
