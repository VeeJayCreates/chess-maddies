# Monthly running cost

An estimate, not a bill. Prices were read from the providers' pages on 26 December 2026.

| Monthly active players | Cloudflare | Email codes | Total |
|---|---|---|---|
| 1,000 | $0, free plan | $0 | **$0** |
| 10,000 | $5 | $20 | **about $25** |
| 100,000 | about $6 | $20 | **about $26** |

Offline play costs nothing. Store fees and a domain name for email are extra.

## Assumptions

Each player a month: 10 online games, 40 other requests, 3 leaderboard views, and 0.3 emailed codes.
Each game: 70 moves in total over 15 minutes. That makes per game about 80 room writes, 205 incoming
messages (billed 20 to 1; keep-alive pings are counted, though they may be free) and 5 other requests.

| | 1,000 | 10,000 | 100,000 | Included free, a day | Included at $5, a month |
|---|---|---|---|---|---|
| Room writes a month | 0.4M | 4M | 40M | 100,000 | 50M |
| Room requests a month | 0.08M | 0.8M | 8M | 100,000 | 1M, then $0.15/M |
| Worker requests a month | 0.07M | 0.65M | 6.5M | 100,000 | 10M |

- **What ends the free plan:** room writes, at about 1,250 online games a day. Past that limit
  online play stops until the next day, so move to the $5 plan before then.
- **Email:** Resend is free to 100 a day, then $20 for 50,000 a month. With Google sign-in only, this is $0.
- **If people play 5 times as much** at 100,000 players, room writes pass what's included and
  Cloudflare rises to about $160 to $170.

## Check after deploying

Rooms sleep between moves, and Cloudflare doesn't bill a room that is able to sleep. If something kept
rooms awake for whole games, 100,000 players could cost roughly $700 a month. Look at "Duration" for
the `GameRoom` class in the dashboard during the first week, and set a billing alert.

Sources: [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/),
[Workers](https://developers.cloudflare.com/workers/platform/pricing/),
[D1](https://developers.cloudflare.com/d1/platform/pricing/), [Resend](https://resend.com/pricing).
