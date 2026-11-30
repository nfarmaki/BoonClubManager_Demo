'use strict';

// The UI criteria are checked in a real browser by tools/ui-check.js (headless Chromium driven by
// Playwright, which is not an app dependency). These tests run that check once and assert its
// result for each criterion. Where Playwright is not installed they are reported as skipped, so a
// skipped run says "not checked here" instead of passing quietly.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');

const hasPlaywright = (() => {
  try {
    require.resolve('playwright');
    return true;
  } catch {
    return false;
  }
})();
const skip = hasPlaywright ? false : 'Playwright is not installed: npm install --no-save playwright && npx playwright install chromium';

let lines = null;
function harness() {
  if (!lines) {
    const run = spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'ui-check.js')], { encoding: 'utf8', timeout: 240_000 });
    lines = `${run.stdout}${run.stderr}`.split('\n');
  }
  return lines;
}

function resultsFor(id) {
  const mine = harness().filter((line) => new RegExp(`^(ok  |FAIL) ${id} `).test(line));
  return { passed: mine.filter((l) => l.startsWith('ok')), failed: mine.filter((l) => l.startsWith('FAIL')) };
}

const criteria = [
  ['AC-29', 'the clubs list shows distinct loading, empty and error states, and recovers'],
  ['AC-30', 'a failed join shows a readable sentence and not a JSON body'],
  ['AC-31', 'the model assist shows a working indicator and a visible failure message'],
  ['AC-32', 'no screen scrolls horizontally at 380, 768 or 1280 pixels'],
  ['AC-33', 'every keyboard stop has a visible focus ring'],
  ['AC-53', 'signing out asks first; Esc or Stay signed in keeps the session'],
  ['AC-54', 'the sign-in form refuses an e-mail with no @ sign and says what to fix'],
  ['AC-58', 'the calendar shows a month grid or a list, states the role in text, and My shelf shows the next meeting'],
  ['AC-59', 'the open clubs list can be searched and says so when nothing matches'],
  ['AC-71', 'the host page shows a summary and every club has its cover and next-meeting line'],
  ['AC-81', 'a host can edit a meeting: the form opens filled, saves changes without adding a second meeting, and can be cancelled'],
  ['AC-80', 'the profile page saves name, avatar and password separately, shows the avatar in the menu, and works by keyboard'],
];

for (const [id, what] of criteria) {
  test(`${id} in a real browser: ${what}`, { skip }, () => {
    const { passed, failed } = resultsFor(id);
    assert.deepEqual(failed, []);
    assert.ok(passed.length >= 1, `the browser check reported nothing for ${id}`);
  });
}

test('AC-34 the coverage command gates at least 80% of lines and branches and one command runs every test', () => {
  const scripts = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).scripts;
  assert.equal(scripts.test, 'node --test');
  const gate = scripts.coverage.split('&&')[0];
  assert.match(gate, /--test-coverage-lines=(8\d|9\d|100)/);
  assert.match(gate, /--test-coverage-branches=(8\d|9\d|100)/);
});
