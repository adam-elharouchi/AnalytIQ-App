# AnalytIQ — the app

The iOS and Android app for AnalytIQ. Students photograph slides and
notes and get flashcards, practice questions and step-by-step solutions,
each traced back to the page it came from.

Expo (SDK 58) + React Native + TypeScript, with Expo Router.

The server is **[adam-elharouchi/AnalytIQ](https://github.com/adam-elharouchi/AnalytIQ)**,
a Flask API. This repository holds no server code. The two meet only at
`/api/v1`, and the API repo's `tests/integration/test_native_client_contract.py`
guards that seam from the server side.

| | |
|---|---|
| Bundle ID / package | `com.myanalytiq.app` (D-057, cannot change after release) |
| Design | `docs/APP_DESIGN.md` + `docs/design/app_mockup.html` in the API repo (D-056) |
| Plan | `docs/NATIVE_APP_PLAN.md` in the API repo: N2 is this build |

## Running it

```bash
npm install
npx expo run:ios          # builds a development app into the iPhone Simulator
npx expo start            # afterwards, just the JS bundler
```

The app talks to production (`https://myanalytiq.com`) unless
`EXPO_PUBLIC_API_URL` is set. Copy `.env.example` to `.env` to point it
at a local Flask.

`ios/` and `android/` are generated (Continuous Native Generation) and
not committed. Change native behaviour in `app.json`, never by hand.

## Checks: the same three CI runs

```bash
npm run typecheck
npm run lint
npm test
```

`npm run check` runs all three.

## Where things are

```
src/app/            screens — every file is a route (Expo Router)
  _layout.tsx       providers; signed-in vs signed-out guard; update gate
  (auth)/           sign-in, sign-up, forgot-password
  (tabs)/           Home · Scan · Solve · Decks (placeholders until N3/N4)
  signin-link.tsx   where a tapped magic link lands
  reset-password.tsx
  +native-intent.tsx  rewrites /reset-password.html → /reset-password
src/api/            the one API client: version header, bearer token, refresh, 426
src/auth/           Keychain token store, session context, typed auth calls
src/components/     Window (the signature), Button, TextField, FloatingWindows…
src/theme/tokens.ts every colour, size and duration; nothing else holds a raw value
__tests__/          Jest (jest-expo)
```

## Rules this code keeps

- **Tokens live in the Keychain / Keystore** (`expo-secure-store`,
  `WHEN_UNLOCKED_THIS_DEVICE_ONLY`), never AsyncStorage.
- **Every request carries `X-AnalytIQ-App-Version`.** A 426 from the
  server shows the update screen and nothing else (D-051).
- **A session ends only on a definite "no".** A refused refresh token
  (401/403) signs the student out. A 5xx or a dropped connection does
  not.
- **Deleting the app signs the student out.** iOS keeps the Keychain when
  an app is deleted, so the first launch of a new install clears it
  (`src/auth/reinstall.ts`, D-074). It tells an update from a reinstall by
  the tables in `analytiq.db`: never rename that file.
- **One refresh at a time.** The server rotates refresh tokens, so
  spending one twice would sign the student out.
- **Brand blue `#2569f4` is for fills only.** As text it fails WCAG AA
  on navy, so text and icons use `brandText` (`#5b8cff`).

## Email links open the app — once two server settings exist

The app is ready: `associatedDomains` and the Android `intentFilters` are
in `app.json`. The server serves `/.well-known/apple-app-site-association`
and `assetlinks.json` (D-053), but they return 404 until Render has:

- `APPLE_TEAM_ID` (from the Apple Developer account) and
  `IOS_BUNDLE_ID=com.myanalytiq.app`
- `ANDROID_PACKAGE_NAME=com.myanalytiq.app` and
  `ANDROID_SHA256_CERT_FINGERPRINTS` (from the Play signing key)

Until then, links open in the browser, as they do today.
