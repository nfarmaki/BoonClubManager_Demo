# Profile tab: design (short)

Status: waiting for the owner's approval. Nothing is built yet.

## Intent and why
A signed-in person can look after their own account: change the display name others see, pick an
avatar, change the password, and choose a colour theme. Today an account cannot be edited at all.

## Goals
- A "Profile" tab in the menu, route `#/profile`.
- Edit display name (same 60-character limit as sign-up).
- Pick an avatar from a built-in set; initials until one is chosen.
- Change password (current password required); accounts made through Google can set a first one.
- Choose one of four themes; the choice follows the account.

## Non-goals
- Changing the e-mail address. Google sign-in links accounts by e-mail and a local e-mail is never
  verified, so letting anyone edit it would allow taking over another person's account.
- Uploading photos (storage on free hosting, file validation, extra attack surface).
- Account deletion, bios, new MCP tools.

## Anti-goals
- Any theme below 4.5:1 text contrast (3:1 for borders and focus), checked by `tools/contrast.js`.
- A flash of the wrong colours on page load.
- Profile rules living in the HTTP layer instead of the service layer.

## Approaches considered
- Avatar: (A) upload a photo, (B) built-in icons plus colour, (C) both. Owner chose **B**.
- Theme storage: browser only, or on the account. Owner chose **on the account**; a copy in
  localStorage avoids the flash.

## Decisions
- **Themes** (colour tokens only): Dark academia (today's), Parchment (light), Maroon (Burgundy), and
  Amethyst with brass (violet surfaces, gold accent). Palettes were checked with the contrast tool;
  Parchment needs a per-theme text-on-spine colour for the calendar leaf (new token).
- **Avatar:** 16 reading icons (open book, stack of books, closed book, bookmark, bookmarks, quill,
  pencil, pen nib, notebook, reading glasses, quotation, library, teacup, candle, reading lamp, old key)
  drawn as inline SVG outlines, 6 colours. Stored as two short keys, never as free text; unknown keys are rejected.
  Shown in the menu, member lists and club cards.
- **Data:** migration 004 (SQLite and Postgres) adds `avatar_icon`, `avatar_color`, `theme` to `users`.
- **Service:** `profile.update(userId, {displayName, avatar, theme})` and
  `profile.changePassword(userId, {currentPassword, newPassword})`; limits and 72-byte guard reused;
  wrong current password counts toward the login limiter.
- **API:** `PATCH /api/me`, `POST /api/me/password`; `GET /api/me` returns the new fields.
- **UI:** one screen with four sections, four states, keyboard operable, tokens only.
- **Tests:** written first, one AC id per behaviour (AC-72 onward), real services, fake hasher as today.

## Icons must be visible on every theme
- Picker icons are stroked with the theme's text token (never a fixed colour), so they follow every theme,
  dark or light. Avatar glyphs are white on the six avatar colours (lowest ratio 4.14:1).
- `tools/contrast.js` gets new pairs, measured per theme: picker icon on its tile (3:1), tile border on
  the page (3:1), avatar glyph on each avatar colour (3:1). Measured so far: icon on tile 11.6 to 12.7:1
  and tile border 3.56 to 5.81:1 in all four themes.
- A browser check looks at the picker in each theme and fails if an icon has no visible stroke.

## Left to the builder
Exact icon drawings, wording of messages, section layout at 380/768/1280 px.
