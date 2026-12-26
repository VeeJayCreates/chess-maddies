# Monthly running cost

An estimate, not a bill. Prices were read from the providers' pages on 26 December 2026.

| Monthly active players | Google Cloud Run | Neon | Total |
|---|---|---|---|
| A group of friends | $0 | $0 | **$0**, if Exampie leaves enough of the free allowance |
| 100 | about $3 | $0 | **about $3** |
| 1,000 | about $36 | about $16 | **about $52** |
| 10,000 | about $45 | $20 to $40 | **about $65 to $85** |
| 100,000 | | | Needs more than one server, which isn't built. Not estimated |

Offline play costs nothing. Email is free on Brevo within its daily limit, which is shared with Exampie.

## Why

Cloud Run charges for every hour in which *anyone* is connected, because an open game connection keeps
the server running. One game or five hundred at once cost the same: about $0.07 an hour, or $45 for a
whole month. That is also the most it can cost, as the server is limited to one copy. This uses
Google's lower price group. Singapore is in the higher one, so expect somewhat more.

Assumes 10 online games of 15 minutes a month for each player, spread through the day. If people play
online less, or all in the evening, it costs less.

## Free allowances

| | Free each month | Shared with Exampie? |
|---|---|---|
| Cloud Run | About 67 hours with someone connected (240,000 CPU-seconds) | **Yes.** One allowance for the whole billing account |
| Secret Manager | 6 versions | Yes |
| Image storage | 0.5 GB | Yes |
| Neon | 100 compute hours (about 400 hours of play) and 1 GB | **No.** Each Neon project has its own |

If the chess project uses up Neon's free compute, Neon stops it until the next month and online play
stops too. Exampie is not affected.

## Compared with Cloudflare

The first version of the server ran on Cloudflare, which doesn't charge for connections that are
waiting. The same estimate there was $0 at 1,000 players and $5 plus email at 10,000. That version is
in the Git history, at "Document deployment, testing, costs and release steps".

Sources: [Cloud Run prices](https://cloud.google.com/run/pricing),
[how connections are billed](https://docs.cloud.google.com/run/docs/triggering/websockets),
[Google's free tier](https://docs.cloud.google.com/free/docs/free-cloud-features),
[Neon plans](https://neon.com/docs/introduction/plans).
