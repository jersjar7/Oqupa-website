# Staging-only link files (LST-13)

`vite build --mode staging` copies every file here over `dist/.well-known/`, so
`oqupa-staging.web.app` serves these instead of the production ones in
`public/.well-known/`. Production builds never see this folder.

Only `assetlinks.json` differs. Debug Android builds (`flutter run`) claim
`oqupa-staging.web.app/property/*` and are signed with the developer's own debug
key, so Android only opens them for a staging link if that key is listed here.
The first two keys are the release keys (same as production); the rest are
debug keys:

| SHA-256 | Whose debug key |
|---|---|
| `DE:BE:BA:10:…:9B:69:D0` | Jerson's Mac (`~/.android/debug.keystore`, valid to 2056) |

To add yours: `keytool -list -v -keystore ~/.android/debug.keystore -storepass android`
(Android Studio's JDK has `keytool`), append the SHA256 line to the list.
Without it, test on an emulator with
`adb shell pm set-app-links --package com.oqupa.app 2 oqupa-staging.web.app`.

There is no staging `apple-app-site-association`: the iPhone file is the same
on both hosts (same app ID, `/property/*` only).

Pinned by `scripts/__tests__/appLinks.test.ts`.
