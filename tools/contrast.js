'use strict';

// Measures WCAG 2.x contrast ratios for the colour pairs the page actually uses, straight from
// public/css/tokens.css, so the numbers cannot drift from the stylesheet.
//   node tools/contrast.js        prints every pair and exits 1 if any text pair is under 4.5:1

const fs = require('node:fs');
const path = require('node:path');

const TOKENS_FILE = path.join(__dirname, '..', 'public', 'css', 'tokens.css');

function readTokens(file = TOKENS_FILE) {
  const css = fs.readFileSync(file, 'utf8');
  return Object.fromEntries([...css.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));
}

function luminance(hex) {
  const channel = (i) => {
    const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function ratio(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const SURFACES = ['color-bg', 'color-surface', 'color-surface-raised'];

// [foreground token, background token, minimum ratio, what it is]
const PAIRS = [
  ...SURFACES.flatMap((bg) => [
    ['color-text', bg, 4.5, 'body text'],
    ['color-text-muted', bg, 4.5, 'secondary text'],
    ['color-accent', bg, 4.5, 'links and accents'],
    ['color-danger', bg, 4.5, 'error text'],
  ]),
  ['color-success', 'color-bg', 4.5, 'success text'],
  ['color-success', 'color-surface', 4.5, 'success text'],
  ['color-text', 'spine-0', 4.5, 'month on the calendar leaf'],
  ['color-bg', 'color-text', 4.5, 'day number on the calendar leaf'],
  ['color-on-accent', 'color-accent', 4.5, 'button text'],
  ['color-on-accent', 'color-accent-strong', 4.5, 'button text on hover'],
  ['color-accent-strong', 'color-bg', 4.5, 'link on hover'],
  ['color-accent-strong', 'color-surface', 4.5, 'link on hover'],
  // The picture inside an avatar is not text, so it needs 3:1 (WCAG 1.4.11) on each avatar colour.
  ...[0, 1, 2, 3, 4, 5].map((n) => ['color-on-avatar', `spine-${n}`, 3, 'avatar picture']),
  // Non-text parts of the interface need 3:1 (WCAG 1.4.11).
  ['color-border', 'color-bg', 3, 'borders and input outlines'],
  ['color-border', 'color-surface', 3, 'borders and input outlines'],
  ['color-border', 'color-surface-raised', 3, 'input outlines'],
  ['color-focus', 'color-bg', 3, 'focus ring'],
  ['color-focus', 'color-surface', 3, 'focus ring'],
  ['color-focus', 'color-surface-raised', 3, 'focus ring'],
];

function measure(tokens = readTokens()) {
  return PAIRS.map(([fg, bg, min, what]) => ({ fg, bg, min, what, value: ratio(tokens[fg], tokens[bg]) }));
}

module.exports = { readTokens, luminance, ratio, measure, PAIRS };

if (require.main === module) {
  const rows = measure();
  for (const r of rows) console.log(`${r.value >= r.min ? 'ok  ' : 'FAIL'} ${r.value.toFixed(2)}:1 (needs ${r.min}) ${r.fg} on ${r.bg}: ${r.what}`);
  process.exit(rows.every((r) => r.value >= r.min) ? 0 : 1);
}
