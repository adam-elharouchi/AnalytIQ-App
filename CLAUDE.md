# AnalytIQ App — working notes for Claude

Read `AGENTS.md` too. It is Expo's own guidance: SDK APIs change every
release, so check the versioned docs, and add native packages with
`npx expo install`.

## What this is

The native app for AnalytIQ Mobile. The server, the spec trail and every
decision record live in **adam-elharouchi/AnalytIQ**: `docs/NATIVE_APP_PLAN.md`
(phases N0–N6), `docs/APP_DESIGN.md` (the design system), and
`docs/DECISIONS.md` (D-056 design, D-057 bundle ID and this repository).
Record new decisions there, not here.

## How Adam wants work done

The same as in the API repository:

1. Summarise the plan and **wait for a go-ahead** before building.
2. Build it.
3. Run the checks.
4. Update the API repo's `docs/DECISIONS.md` and `docs/BUILD_LOG.md`.
5. Explain what changed in plain language.

Work on `claude/<branch>` and never commit to `main` directly. He merges
by saying "merge".

## Rules that do not bend

- **Never commit secrets.** No keys, tokens or passwords in code, tests or
  fixtures. `.env` is ignored. Anything an app ships is public, so a
  secret cannot live here at all: AI keys stay on the server.
- **The API decides.** The app shows what the server computed. It never
  re-derives a mark, an answer or a source quote. (In the API repo:
  "construct the trusted field yourself".)
- **Tokens only in `expo-secure-store`.**
- **Every raw colour or size goes in `src/theme/tokens.ts`.**
- **Prove the test catches the bug.** Break the code, watch the test fail,
  restore it, and say so in the commit.

## The checks CI runs

```bash
npm run typecheck && npm run lint && npm test
```
