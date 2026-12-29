# Release checklist and known limits

**State: ready for a private test, not for the public.**

## Before testing with friends

- [x] Deploy the server
- [x] Build a preview APK ([DEPLOY.md](DEPLOY.md))
- [ ] Play an online game between two phones, one on mobile data
- [ ] Try airplane mode, the Maximum level, the location button and sharing an invitation

## Before a public release

- [ ] **Follow Stockfish's licence.** The app is published under GPL-3.0 too. Upload the exact code of
      each version you release, with a tag. App Store terms are widely seen as conflicting with the
      GPL, so get legal advice before an iPhone release.
- [ ] Put the server on your own domain. The address is built into the app, so changing it later means an update
- [x] Choose the app's name
- [x] Choose the permanent package name: `com.chessmaddies.app`
- [x] Check nobody else uses "Chess Maddies": no other app or site found on 29 December 2026. This isn't a trademark search
- [ ] Publish the [privacy policy](PRIVACY-POLICY.md), terms and deletion page by deploying the server. The app links to them
- [ ] Fill in Play Console from [the listing and answers](play-store/LISTING.md)
- [ ] Run the closed test Google requires: 12 people for 14 days
- [x] Add a way to report offensive usernames, and a blocked-word list
- [ ] For iPhone: test it, and add Sign in with Apple if Google sign-in stays
- [ ] Set up crash reporting and a billing alert

## Known limits

- Two friends with several accounts could still fake ratings and points, and someone could use an engine.
- Someone with technical skill could send in made-up wins against the computer. A limit of 500 points a day
  contains it. If it becomes a problem, rank by online points only.
- Online games have no clock. A player who stays connected but doesn't move can stall for 24 hours.
- Past games are listed but can't be replayed.
- Difficulty names have not been compared with human ratings.
- A room's code opens an invitation page, not the installed app, until the app is linked to a domain.
- `npm audit` reports 7 issues, 2 of them high. The high ones are in a library that `react-native-svg` uses to read
  CSS in SVG files, which this app doesn't do. The others are in Expo's build tools. The suggested
  fix would downgrade both, so wait for their updates.

## Left out on purpose

AI coach, opponent personalities, daily challenges, Chess Detective, social sharing
and tournaments. Computer play takes any rules and any engine, and ratings are stored per mode, so
these can be added without rewriting what's here.
