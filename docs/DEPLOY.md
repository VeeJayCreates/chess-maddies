# Setting up and deploying

The server runs on Google Cloud Run in Singapore, in the same Google project as Exampie, with its own
Neon database. It has not been deployed yet.

## Server

1. In [Neon](https://console.neon.tech), create a **new project** called `chess`, region AWS Singapore.
   Don't reuse Exampie's: a separate project has its own free allowance.
2. Copy `apps/server/.env.example` to `apps/server/.env.production` and paste in the project's pooled
   connection string as `DATABASE_URL`. Git ignores that file.
3. `npm run deploy -w server` shows the plan and changes nothing.
4. `npm run deploy -w server -- --apply` deploys and checks the live server. The tables and city list
   are created the first time it starts.

Run step 4 again to release a new version or change a setting. Players in a game reconnect by
themselves. To go back, choose the earlier revision in the Cloud Run console; database changes are not
undone.

| Setting | Needed for | Meaning |
|---|---|---|
| `DATABASE_URL` | Everything | Neon's pooled connection string |
| `BREVO_API_KEY` | Email codes | A Brevo API key. Make one just for chess, so it can be cancelled alone |
| `EMAIL_FROM` | Email codes | A sender verified in Brevo, such as `Chess <codes@example.com>` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in | A "Web application" OAuth client. Its redirect address is `<address>/auth/google/callback` |

A sign-in method stays hidden in the app until its settings are there. Time limits, such as how long an
invitation lasts, are in `apps/server/src/env.ts` and can be overridden by variables of the same name.
`DEV_LOGIN` prints sign-in codes in the log; the server refuses to start with it in production.

**Keep it at one server.** Live games are held in its memory, so `--max-instances` must stay at 1.

## App

1. Choose a permanent package name and set `android.package` (and `ios.bundleIdentifier`) in
   `apps/mobile/app.json`. It can't be changed after the first store upload.
2. Put the server's address in both places in `apps/mobile/eas.json`.
3. `cd apps/mobile`, `npx eas-cli login`, then `npx eas-cli build -p android --profile preview` for an
   APK to install directly, or `--profile production` for the Play Store.

| Variable | Where | Meaning |
|---|---|---|
| `EXPO_PUBLIC_SERVER_URL` | `eas.json` | Server address. It is public, so never put a secret in an `EXPO_PUBLIC_` variable |
