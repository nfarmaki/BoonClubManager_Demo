# The profile feature, explained simply

This is for explaining the feature out loud. It describes what the code does; the project's `DEFENSE.md` is where your own words go.

## What a person can do
Change their display name, pick an avatar, change their password (or set a first one if they signed up with Google). They cannot change their e-mail or upload a photo.

## One request, traced: "Save name"
1. `public/js/profile.js` sends `PATCH /api/me` with `{ displayName: "Ana" }`. The browser adds the session cookie.
2. `src/routes/auth.js` checks there is a session (`requireAuth`, otherwise 401) and calls `profile.update(userId, body)`. The route has no rules.
3. `src/services/profile.js` checks everything first: the user exists, the body has only `displayName` and/or `avatar`, the name is text, not empty, at most 60 characters.
4. Only then `src/data/repos.js` writes. The column names come from a fixed list in the code, never from the request, so a request cannot choose what to overwrite.
5. The service returns the public user (never the password hash) and the page updates the menu.

## Why the rules are like this
- **The id comes from the session, not the request.** There is no way to say "change user 7", so nobody can edit someone else.
- **Avatar keys come from fixed lists** (16 icons, 6 colours). The database only ever holds those keys, so nothing a user typed can end up in the page as markup.
- **E-mail is read only.** Google sign-in links to an account by e-mail. If anyone could change theirs, they could set it to someone else's address and take over their Google login.
- **A wrong current password is a 400, not a 401.** The page treats a 401 as "your session ended" and signs you out; a typo should not.
- **Wrong current passwords are counted** by the same limiter as sign-ins: five wrong guesses from one address, then a 429 for a while. Otherwise someone on a borrowed, signed-in computer could guess the password here.
- **A Google-only account has no password**, so there is nothing to confirm; it may set a first one.
- **One password rule** (`checkNewPassword` in `validate.js`) is used for sign-up and for change, so the two cannot drift apart.

## How the avatar is drawn
`public/js/avatars.js` holds 16 small outline drawings as SVG paths. They are stroked with `currentColor`, so they take the text colour of wherever they sit and are visible on every background. The circle colour is one of the book spine colours from `tokens.css`. With no avatar, the circle shows initials.

## What the tests prove
- `tests/profile.test.js`: the rules above, against the real services and database (AC-72, AC-73, AC-75, AC-76, AC-78).
- `tests/http.test.js`: the same through the real web server (needs a full `npm install`).
- `tests/contrast.test.js`: the picture colour is readable on all six circle colours (AC-79).
- `tools/ui-check.js`: a real browser clicks through the page, by keyboard too (AC-80).

## Likely questions
- *Why not let people change their e-mail?* See above: account takeover through the Google link.
- *Where is the password stored?* Only as a bcrypt hash; the page never receives it.
- *What stops a huge name?* The 60-character limit is checked in the service, and the input has `maxlength` from the same server setting.
