# Setting up and deploying

The server is live at `https://chess-server.ercess.workers.dev`, with its database in Asia-Pacific.

To release a change, run `npm run deploy -w server`. If there are new files in `apps/server/migrations`,
run `npm run migrate -w server` first.

## Server, from nothing

Only needed for a new account. Steps 1 to 4 are done.

You need a Cloudflare account; the free plan is enough to start.

1. `cd apps/server`, then `npx wrangler login`.
2. `npx wrangler d1 create chess`. Put the id it prints in `wrangler.jsonc`, replacing the one there.
3. `npm run migrate` creates the tables and the city list.
4. `npm run deploy` prints the server's address.
5. Open `<address>/config`. It lists which sign-in methods are on.

Each sign-in method stays hidden in the app until its secrets are set, with
`npx wrangler secret put NAME`:

| Secret | Needed for | Meaning |
|---|---|---|
| `BREVO_API_KEY` | Email codes | A Brevo API key. Make one just for chess, so it can be cancelled alone |
| `EMAIL_FROM` | Email codes | A sender verified in Brevo, such as `Chess <codes@example.com>` |
| `GOOGLE_CLIENT_ID` | Google | A "Web application" OAuth client |
| `GOOGLE_CLIENT_SECRET` | Google | Its secret. The redirect address is `<address>/auth/google/callback` |

The installed Android app uses Android's own account picker instead of the browser. For that, the same
Google project also needs an "Android" OAuth client for each certificate the app is signed with: package
`com.chessmaddies.app` and the certificate's SHA-1. The Play Store signs the app again with its own
certificate, so add that one too before release (Play Console, App signing). No key goes in the code.

Google sign-in only returns to the installed app. To test it in Expo Go against the live server, deploy
with the phone's exact address. The next ordinary `npm run deploy` removes it again:

```
npx wrangler deploy --var EXPO_RETURN:exp://192.168.1.11:8081/--/sign-in
```

Never set `DEV_LOGIN` in production: it prints sign-in codes in the log. For local secrets use
`apps/server/.dev.vars`, and don't commit it.

Time limits are the `vars` in `wrangler.jsonc`. To undo a release, run `npx wrangler rollback`. It
does not undo database migrations.

## App

1. Choose a permanent package name and set `android.package` (and `ios.bundleIdentifier`) in
   `apps/mobile/app.json`. It can't be changed after the first store upload.
2. The server's address is in both places in `apps/mobile/eas.json`. Change it there if it moves.
3. `cd apps/mobile`, `npx eas-cli login`, then `npx eas-cli build -p android --profile preview` for an
   APK to install directly, or `--profile production` for the Play Store.

| Variable | Where | Meaning |
|---|---|---|
| `EXPO_PUBLIC_SERVER_URL` | `eas.json` | Server address. It is public, so never put a secret in an `EXPO_PUBLIC_` variable |
