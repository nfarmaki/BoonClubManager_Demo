# Agent Log

## Session 1 — Project setup

**Date:** 2026-11-29

**Goal:** Choose the project topic and write SPEC.md and AGENTS.md for Book Club Manager.

**Actions:** Reviewed the course brief, drafted the spec and the first services with Claude, ran the tests.

**Changes made:** Added SPEC.md, AGENTS.md, the database migration, the services and the tests.

**Result:** 32 tests pass; the spec check passes once these logs exist.

## Session 2 — Interface, sign-in and the model feature

**Date:** 2026-11-29

**Goal:** Build the screens, finish sign-in and connect the real Gemini API.

**Actions:** Built the screens with design tokens, a sign-in page with a Google button, a sign-out confirmation, a calendar and search, and a demo seed. Checked every screen at three widths in a headless browser and with a contrast tool. Created a Gemini key, found that two model names failed (a 404, then a 503 and a timeout), and switched the default to `gemini-flash-lite-latest`.

**Changes made:** `public/` (screens and CSS tokens), `tools/ui-check.js`, `tools/contrast.js`, `src/seed.js`, AC-48 to AC-59 in SPEC.md, `docs/UI.md` with screenshots.

**Result:** The browser check passes in headless Chromium; the model feature gave valid questions for real notes and the fallback showed for each real failure. Not yet checked: a person using only the keyboard on a real browser and phone.

## Session 3 — Deployment on PostgreSQL

**Date:** 2026-11-29 to 2026-11-30

**Goal:** Put the app on a public address that survives restarts.

**Actions:** Made every database call asynchronous behind one interface with a SQLite driver and a PostgreSQL driver, with a separate set of numbered migrations for each. Moved browser sessions into the database. Added a Dockerfile, a Render blueprint and `docs/DEPLOY.md`. Created the Neon database and the Render service, set the secrets in Render's dashboard, set up the Google OAuth client in Testing mode, and filled in `liveUrl`.

**Changes made:** `src/data/` (drivers and `connect.js`), `src/infra/sessionStore.js`, the services and routes made asynchronous, `Dockerfile`, `render.yaml`, `docs/DEPLOY.md`, `READINESS.md`, AC-60 and AC-62.

**Result:** The public site answers `/health`, and registering, signing in and Google sign-in work on it. The PostgreSQL driver is tested against a fake pool only, which is listed in `READINESS.md` as the first known gap.

**What I corrected:** a test that raced the sign-out dialog closing (the check was wrong, not the app); the UI criteria had no test under `tests/`, so I added tests that run the browser check; a few acceptance-criterion numbers I had cited wrongly in `READINESS.md`.

## Session 4 — Profile page

**Date:** 2026-11-30

**Goal:** Let a signed-in person edit their own details: display name, avatar and password (colour themes were designed too, and are left for a later release).

**Actions:** Talked through the idea first: what to allow (no e-mail change, no photo upload, and why), avatar and theme options, a clickable mockup in the chat, and a written design and plan (`docs/superpowers/`). Then built it in order with the tests first: migration 004 and the avatar lists, the profile service, the two routes, a contrast check for the avatar picture, and the screen.

**Changes made:** `migrations/*/004_profile.sql`, `src/services/profile.js`, `publicUser.js`, `validate.js` (one password rule for sign-up and change), `src/routes/auth.js`, `public/js/profile.js`, `public/js/avatars.js`, the menu and club cards, AC-72 to AC-80 in SPEC.md.

**Result:** the new service tests and the browser check (114 checks) pass. The HTTP tests for the new routes could not run where the code was written (no `express` installed there), so they need a run on a full install.

**What I corrected:** my first avatar colour circles were empty because a later CSS rule overrode them (found by looking at the screenshot); the first draft of one browser check read an older success message and failed although the app was right.

