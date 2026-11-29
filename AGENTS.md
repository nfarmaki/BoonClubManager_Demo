# Instructions for the agent

Read this file at the start of every session. `SPEC.md` is the source of truth for scope, non-goals and acceptance criteria. Ask before anything on the "Always ask before" list.

## Project

Book Club Manager: readers join reading circles, hosts run them. A host creates a club with a member capacity, assigns a current book and schedules meetings. A host can ask a model for draft discussion questions and tags, then edit and confirm them. Any signed-in user can be both reader and host.

## Commands

Run from the repository root.

- Install: `npm install`
- Run: `npm start`
- Test: `npm test`
- Coverage: `npm run coverage` (tests plus coverage, branches included)
- MCP server: `npm run --silent mcp`
- Spec check: `node checks/ex2.mjs`

Add each script to `package.json` when the matching feature is first built; do not claim a command works until it has been run.

## Conventions

- Node.js and Express for the REST API, SQLite locally, PostgreSQL for deployment, plain HTML, CSS and JavaScript for the UI.
- HTTP handlers in `src/routes/`, rules and authorization in `src/services/`, SQL in `src/data/`.
- Schema changes are new numbered files in `migrations/`. Never edit a migration that has already run.
- Every acceptance criterion in `SPEC.md` has an id such as AC-11, and a test whose title contains that id.
- Design tokens (colour, spacing, type, radius) live in one CSS file; no typed-in values elsewhere.
- Every screen handles loading, empty, error and success, and errors are readable sentences.
- Environment variables for every secret; `.env.example` holds placeholders only.
- Build one vertical slice at a time and do not expand scope past `SPEC.md`.

## Layers

- HTTP route → service → data → database.
- MCP tool → the same service → data → database.

Routes translate HTTP to service calls and results to responses. Services validate input, check authorization (host-only actions, own-membership-only actions), enforce capacity and own transactions. Only the data layer touches the database.

## The model feature

- Provider: Gemini API, called only by `src/services/discussionAssistant.js`, with the client passed in so tests can fake it.
- Key from `GEMINI_API_KEY`; never commit, print or log it.
- Timeout of 8 seconds. Missing key, timeout, 429, provider error and invalid output all return the manual fallback.
- Validate before showing anything: exactly 3 non-empty questions, at most 2 tags, tags only from the fixed list in `SPEC.md`.
- Output is never saved without the host's explicit confirmation.
- Logs record outcome and duration only, never the pasted text or the output.
- Tests use a fake client and never call the real provider.

## The MCP server

- Lives in `mcp-server/`; it grows out of Exercise 1. The two Exercise 1 tools (`find_lecture`, `search_lectures`) stay, because `node mcp-server/check.mjs` and CI require them. The project tools are in `src/mcp/tools.js`, the protocol loop in `src/mcp/protocol.js`.
- Nothing but protocol may be written to stdout; log to stderr.
- Every tool calls the same service function as the matching HTTP route. A tool never writes its own query.
- The server acts as one user: the owner of the access token in `MCP_TOKEN` (created with `POST /api/me/tokens`), never as an admin. The token is checked on every call.
- Each tool description is at least 20 characters; the description is what the model reads when choosing.
- Update the tool table in `SPEC.md` and ask before adding, renaming or removing a tool.

## Tests and coverage

- Spend tests on the service layer first; it holds the rules.
- Cover branches as well as lines: a decision that no test makes false or true is unchecked code.
- Target 100% on services and at least 80% overall.
- A test that asserts nothing proves nothing; assert the outcome and the database state.
- Never weaken a test or lower a threshold to get a pass.

## Always ask before

- deleting files or folders
- editing a migration that has already run
- installing or removing dependencies
- pushing, tagging or changing CI
- touching secrets, `.env` or OAuth settings
- changing an authentication or authorization rule
- adding, renaming or removing an MCP tool
- changing a coverage threshold
- sending user data to a third-party model

## Never

- commit passwords, API keys, session secrets or OAuth client secrets
- put SQL or authorization checks in a route handler or an MCP tool
- let an MCP tool act as an admin or bypass a service
- link accounts on an e-mail address the provider has not verified
- save model output without the host's confirmation
- change or delete tests merely to force a pass
- log user data, pasted notes, prompts or tokens

## UI checks

- `node tools/contrast.js` measures the colour tokens; `npm test` runs it as AC-51.
- `node tools/ui-check.js` is the browser check for AC-29 to AC-33. It needs Playwright (`npm install --no-save playwright && npx playwright install chromium`) and is not part of `npm test`.
- Colours, spacing and type sizes come from `public/css/tokens.css` only (AC-52).
- `npm run seed` adds demo readers, clubs and meetings to the local database (never in production). The demo password is printed by the command and works for local demo accounts only.
