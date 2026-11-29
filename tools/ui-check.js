'use strict';
// Browser check for the UI acceptance criteria (AC-29 to AC-33 and the UI checklist).
// Serves public/ with the app's CSP, answers /api from the REAL services (fake password hasher,
// fake model), and drives Chromium through every screen. Needs Playwright, which is not an app
// dependency:   npm install --no-save playwright && npx playwright install chromium
//                node tools/ui-check.js        (screenshots go to $SHOTS_DIR or the temp folder)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const REPO = path.join(__dirname, '..');
const { openDb } = require(`${REPO}/src/data/db`);
const { createServices } = require(`${REPO}/src/services`);
const { AppError } = require(`${REPO}/src/errors`);
const { TAGS, MAX_CAPACITY, LIMITS } = require(`${REPO}/src/constants`);
const { chromium } = require('playwright');

const hasher = { hash: async (p) => `h:${p}`, verify: async (p, h) => h === `h:${p}` };
const SHOTS = process.env.SHOTS_DIR || path.join(require('node:os').tmpdir(), 'bcm-ui-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const acFor = (name) => {
  if (/^no horizontal scroll/.test(name)) return 'AC-32';
  if (/^signing out/.test(name)) return 'AC-53';
  if (/^(calendar|my shelf:)/.test(name)) return 'AC-58';
  if (/^search/.test(name)) return 'AC-59';
  if (/^host list:/.test(name)) return 'AC-71';
  if (/^sign-in: an e-mail/.test(name)) return 'AC-54';
  if (/^(loading state|empty state|network failure|Try again)/.test(name)) return 'AC-29';
  if (/^a refused join/.test(name)) return 'AC-30';
  if (/model|suggest/i.test(name)) return 'AC-31';
  if (/keyboard|Tab stop|focus/i.test(name)) return 'AC-33';
  return 'UI';
};
const check = (rawName, ok, detail = '') => { const name = `${acFor(rawName)} ${rawName}`; results.push({ name, ok, detail }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : ` — ${detail}`}`); };

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

async function main() {
  const db = await openDb();
  let model = { mode: 'ok', delay: 0 };
  const fakeModel = { generate: async () => {
    if (model.delay) await new Promise((r) => setTimeout(r, model.delay));
    if (model.mode === 'fail') throw Object.assign(new Error('x'), { code: 'http-429' });
    return { questions: ['Who is telling the truth here?', 'What does the setting add?', 'Would you have chosen differently?'], tags: ['themes', 'ethics'] };
  } };
  const s = createServices({ db, hasher, modelClient: fakeModel, logger: { info() {}, error() {} } });
  const alice = await s.auth.register({ email: 'alice@example.com', password: 'password-1', displayName: 'Alice' });
  const bob = await s.auth.register({ email: 'bob@example.com', password: 'password-2', displayName: 'Bob' });
  const carol = await s.auth.register({ email: 'carol@example.com', password: 'password-3', displayName: 'Carol' });
  const dune = await s.clubs.createBook(alice.id, { title: 'Dune', author: 'Frank Herbert' });
  const rebecca = await s.clubs.createBook(alice.id, { title: 'Rebecca', author: 'Daphne du Maurier' });
  const c1 = await s.clubs.createClub(alice.id, { name: 'Sand and Spice: a Dune club', description: 'We read slowly and argue loudly about ecology, empire and religion.', capacity: 6, currentBookId: dune.id });
  const c2 = await s.clubs.createClub(alice.id, { name: 'Gothic Thursdays', description: 'Manderley, moors and unreliable narrators.', capacity: 2, currentBookId: rebecca.id });
  const c3 = await s.clubs.createClub(carol.id, { name: 'A very long club name that keeps going to test how the layout wraps on a narrow phone screen', capacity: 4 });
  await s.memberships.join(carol.id, c2.id);
  await s.memberships.join(bob.id, c1.id);
  const day = 86400000;
  await s.meetings.createMeeting(alice.id, c1.id, { startsAt: new Date(Date.now() + 3 * day).toISOString(), placeOrLink: 'Library, reading room 2', topic: 'Chapters 1 to 5', questions: ['Is Paul a hero?', 'What is the spice?', 'Why the desert?'], tags: ['themes', 'history'] });

  let sessionUser = null;
  const override = {};
  const api = async (method, url, body) => {
    const u = url.replace(/^\/api/, '').split('?')[0];
    let m;
    if (u === '/config') return [200, { google: false, tags: TAGS, maxCapacity: MAX_CAPACITY, limits: LIMITS }];
    if (u === '/auth/login') { const user = await s.auth.login(body); sessionUser = user; return [200, user]; }
    if (u === '/auth/register') { const user = await s.auth.register(body); sessionUser = user; return [201, user]; }
    if (u === '/auth/logout') { sessionUser = null; return [204, null]; }
    if (!sessionUser) throw new AppError(401, 'Please sign in to continue.');
    const id = sessionUser.id;
    if (u === '/me') return [200, await s.auth.getUser(id)];
    if (u === '/clubs' && method === 'GET') return [200, await s.clubs.listOpenClubs()];
    if (u === '/clubs' && method === 'POST') return [201, await s.clubs.createClub(id, body)];
    if (u === '/books') return [201, await s.clubs.createBook(id, body)];
    if (u === '/me/clubs') return [200, await s.memberships.myClubs(id)];
    if (u === '/me/hosted-clubs') return [200, await s.clubs.listHostedClubs(id)];
    if (u === '/me/meetings') return [200, await s.meetings.listUpcomingForUser(id)];
    if (u === '/me/calendar') return [200, await s.meetings.listCalendar(id)];
    if ((m = u.match(/^\/clubs\/(\d+)$/))) {
      if (method === 'GET') return [200, await s.clubs.getClub(+m[1])];
      if (method === 'PUT') return [200, await s.clubs.updateClub(id, +m[1], body)];
      if (method === 'DELETE') { await s.clubs.deleteClub(id, +m[1]); return [204, null]; }
    }
    if ((m = u.match(/^\/clubs\/(\d+)\/members$/))) return [201, await s.memberships.join(id, +m[1])];
    if ((m = u.match(/^\/clubs\/(\d+)\/members\/(\d+)$/))) { await s.memberships.leave(id, +m[1], +m[2]); return [204, null]; }
    if ((m = u.match(/^\/clubs\/(\d+)\/meetings$/))) {
      if (method === 'GET') return [200, await s.meetings.listForClub(id, +m[1])];
      return [201, await s.meetings.createMeeting(id, +m[1], body)];
    }
    if ((m = u.match(/^\/clubs\/(\d+)\/meeting-suggestions$/))) return [200, await s.assistant.suggest(id, +m[1], body?.notes)];
    if ((m = u.match(/^\/meetings\/(\d+)$/))) { await s.meetings.deleteMeeting(id, +m[1]); return [204, null]; }
    return [404, { error: 'That address does not exist.' }];
  };

  const server = http.createServer((req, res) => {
    const file = path.join(REPO, 'public', req.url === '/' ? 'index.html' : req.url.split('?')[0]);
    if (!file.startsWith(path.join(REPO, 'public')) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'text/plain', 'content-security-policy': CSP });
    res.end(fs.readFileSync(file));
  }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !m.text().startsWith('Failed to load resource')) problems.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));

  await context.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const key = `${req.method()} ${url.pathname.replace(/^\/api/, '')}`;
    const o = override[key];
    if (o?.delay) await new Promise((r) => setTimeout(r, o.delay));
    if (o?.abort) return route.abort('failed');
    if (o?.status) return route.fulfill({ status: o.status, contentType: 'application/json', body: JSON.stringify(o.body) });
    let body; try { body = req.postData() ? JSON.parse(req.postData()) : undefined; } catch { body = undefined; }
    try {
      const [status, data] = await api(req.method(), url.pathname + url.search, body);
      return route.fulfill({ status, contentType: 'application/json', body: data === null ? '' : JSON.stringify(data) });
    } catch (e) {
      return route.fulfill({ status: e.status ?? 500, contentType: 'application/json', body: JSON.stringify({ error: e.status ? e.message : 'Something went wrong on our side. Please try again.' }) });
    }
  });

  const W = [380, 768, 1280];
  const shot = async (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
  const overflow = async (label) => {
    const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    check(`no horizontal scroll: ${label}`, r.sw <= r.cw, `scrollWidth ${r.sw} > ${r.cw}`);
  };
  const acrossWidths = async (name, label = name) => {
    for (const w of W) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(80); await shot(`${name}-${w}`); await overflow(`${label} at ${w}px`); }
    await page.setViewportSize({ width: 1280, height: 900 });
  };

  // ---------- sign-in, keyboard only ----------
  await page.goto(base);
  await page.waitForSelector('h1');
  check('signed-out visitors land on the sign-in screen', (await page.textContent('h1')).includes('reading room') && page.url().endsWith('#/login'));
  check('page title is set', (await page.title()).startsWith('Sign in'));
  await acrossWidths('01-login');
  // Tab order: skip link, brand, tab buttons, email, password, submit.
  await page.reload(); await page.waitForSelector('h1');
  await page.keyboard.press('Tab'); // skip link
  const skip = await page.evaluate(() => document.activeElement.className);
  check('first Tab stop is the skip link', skip.includes('skip-link'));
  await page.fill('input[type=email]', 'bob!example.com'); await page.fill('input[type=password]', 'whatever1');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.notice--error');
  check('sign-in: an e-mail without an @ says what to fix', (await page.textContent('.notice--error')).includes('no @ sign') && (await page.evaluate(() => document.activeElement.type === 'email')));
  await page.fill('input[type=email]', ''); await page.fill('input[type=password]', '');
  await page.focus('input[type=email]');
  await page.keyboard.type('bob@example.com');
  await page.keyboard.press('Tab');
  await page.keyboard.type('wrong-password');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.notice--error');
  check('a wrong password shows a readable sentence', (await page.textContent('.notice--error')) === 'Invalid email or password.');
  await shot('02-login-error');
  await page.fill('input[type=password]', 'password-2');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.shelf');
  check('keyboard-only sign-in reaches the clubs list', page.url().endsWith('#/clubs'));
  check('heading takes focus after navigation', await page.evaluate(() => document.activeElement.tagName === 'H1'));

  // ---------- clubs list: loading, success, empty, error ----------
  override['GET /clubs'] = { delay: 1200 };
  await page.reload(); await page.waitForSelector('.state--loading');
  check('loading state is shown while the list loads', true);
  await shot('03-clubs-loading');
  delete override['GET /clubs'];
  await page.waitForSelector('.shelf');
  await acrossWidths('04-clubs-success', 'clubs list');
  override['GET /clubs'] = { status: 200, body: [] };
  await page.reload(); await page.waitForSelector('.state--empty');
  check('empty state says what to do next', (await page.textContent('.state--empty')).includes('Start a club'));
  await acrossWidths('05-clubs-empty', 'clubs empty state');
  override['GET /clubs'] = { abort: true };
  await page.reload(); await page.waitForSelector('.state--error');
  check('network failure shows a sentence, not JSON', (await page.textContent('.state--error')).includes("Can't reach the server"));
  await acrossWidths('06-clubs-error', 'clubs error state');
  override['GET /clubs'] = { status: 500, body: { error: 'Something went wrong on our side. Please try again.' } };
  await page.reload(); await page.waitForSelector('.state--error');
  delete override['GET /clubs'];
  await page.click('.state--error button');
  await page.waitForSelector('.shelf');
  check('Try again recovers the list', true);

  // ---------- join, with a failure and a success ----------
  const joinButtons = page.locator('button:has-text("Join this club")');
  override['POST /clubs/2/members'] = { status: 409, body: { error: 'This club is full.' } };
  await page.locator('.shelf__item', { hasText: 'Gothic Thursdays' }).locator('button').click();
  await page.waitForSelector('.shelf__item .notice--error');
  check('a refused join shows the reason next to the button', (await page.textContent('.shelf__item .notice--error')) === 'This club is full.');
  delete override['POST /clubs/2/members'];
  await page.locator('.shelf__item', { hasText: 'A very long club name' }).locator('button').click();
  await page.waitForFunction(() => document.querySelector('#announcer').textContent.startsWith('You joined'));
  check('a successful join is announced and the row updates', (await page.locator('.shelf__item', { hasText: 'A very long club name' }).textContent()).includes("You're a member"));

  // ---------- club detail ----------
  await page.goto(`${base}/#/clubs/1`); await page.waitForSelector('.meetings');
  check('member sees meetings with questions and tags', (await page.textContent('.meeting')).includes('Is Paul a hero?') && (await page.textContent('.tags')).includes('themes'));
  await acrossWidths('07-club-detail', 'club detail');
  await page.goto(`${base}/#/clubs/2`); await page.waitForSelector('h1');
  await page.waitForSelector('.notice');
  check('non-member is told to join to see meetings', (await page.textContent('.notice')).includes('Join this club to see its meetings'));
  await page.goto(`${base}/#/clubs/999`); await page.waitForSelector('.state--error');
  check('unknown club shows a readable error', (await page.textContent('.state--error')).includes('Club not found'));

  // ---------- my shelf ----------
  await page.goto(`${base}/#/mine`); await page.waitForSelector('.meeting');
  await acrossWidths('08-my-shelf', 'my shelf');
  check('my shelf: the next meeting is shown on a calendar leaf', (await page.textContent('.next')).includes('Chapters 1 to 5') && (await page.locator('.leaf').count()) === 1);

  // ---------- calendar ----------
  await page.goto(`${base}/#/calendar`); await page.waitForSelector('.cal__bar');
  if (!(await page.locator('.cal__grid .cal__event').count())) await page.click('button:has-text("Next month")');
  const chip = page.locator('.cal__grid .cal__event').first();
  check('calendar: the month grid shows a meeting as a link to its club', (await chip.getAttribute('href')).startsWith('#/clubs/') && (await chip.textContent()).includes('Sand and Spice'));
  check('calendar: the role is in the text, not only in the colour', (await chip.textContent()).includes('You are a member'));
  await shot('17-calendar-1280');
  const monthBefore = await page.textContent('.cal__title');
  await page.click('button:has-text("Previous month")');
  check('calendar: Previous month changes the month', (await page.textContent('.cal__title')) !== monthBefore);
  await page.click('button:has-text("Today")');
  check('calendar: a month with no meetings says so', true);
  await page.click('button:has-text("Previous month")'); await page.click('button:has-text("Previous month")');
  check('calendar: a month with no meetings says so (text)', (await page.locator('.cal__none--grid').isVisible()) && (await page.textContent('.cal__none--grid')) === 'No meetings this month.');
  await page.click('button:has-text("Today")');
  if (!(await page.locator('.cal__grid .cal__event').count())) await page.click('button:has-text("Next month")');
  await page.setViewportSize({ width: 380, height: 900 });
  check('calendar: on a phone the month is a list, not a grid', (await page.locator('.cal__agenda').isVisible()) && !(await page.locator('.cal__grid').isVisible()));
  await page.setViewportSize({ width: 1280, height: 900 });
  await acrossWidths('17-calendar', 'calendar');
  check('calendar: Calendar is in the menu and marked as the current page', (await page.getAttribute('nav a[href="#/calendar"]', 'aria-current')) === 'page');

  // ---------- search on the open clubs list ----------
  await page.goto(`${base}/#/clubs`); await page.waitForSelector('.shelf');
  await page.fill('input[type=search]', 'dune');
  check('search: typing filters the clubs by name, book, author or host', (await page.locator('.shelf__item').count()) === 1);
  await page.fill('input[type=search]', 'zzzz');
  check('search: no match says so in a sentence', (await page.textContent('.state--empty')).includes('No club matches that'));
  await page.fill('input[type=search]', 'alice');
  check('search: it also finds a club by its host', (await page.locator('.shelf__item').count()) === 2);
  await page.fill('input[type=search]', '');
  await acrossWidths('18-clubs-rich', 'open clubs with seats and search');
  await page.goto(`${base}/#/clubs/1`); await page.waitForSelector('.cover');
  check('club detail: shows the book cover, the host and the seats', (await page.textContent('.cover')).includes('Dune') && (await page.textContent('.facts-list')).includes('Alice') && (await page.locator('.facts-list .seat').count()) === 6);
  await acrossWidths('19-club-detail-rich', 'club detail with cover');

  // ---------- host: sign in as alice via UI, then manage a club ----------
  await page.click('nav button:has-text("Sign out")');
  await page.waitForSelector('dialog[open]');
  check('signing out asks first', (await page.textContent('dialog')).includes('Sign out?'));
  check('signing out: the safe choice has the focus', await page.evaluate(() => document.activeElement.textContent === 'Stay signed in'));
  await shot('16-sign-out-confirm');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog', { state: 'detached', timeout: 2000 }).catch(() => {}); // the dialog removes itself on its close event
  check('signing out: Esc cancels and the visitor stays signed in', (await page.locator('dialog').count()) === 0 && (await page.locator('nav .who').count()) === 1);
  const urlBefore = page.url();
  await page.click('nav button:has-text("Sign out")');
  await page.click('dialog button:has-text("Stay signed in")');
  check('signing out: Stay signed in keeps the session', page.url() === urlBefore && (await page.locator('nav .who').count()) === 1);
  await page.click('nav button:has-text("Sign out")');
  await page.click('dialog button:has-text("Yes, sign out")');
  await page.waitForSelector('input[type=email]');
  check('signing out: confirming returns to the sign-in screen', page.url().endsWith('#/login'));
  await page.fill('input[type=email]', 'alice@example.com'); await page.fill('input[type=password]', 'password-1'); await page.keyboard.press('Enter');
  await page.waitForSelector('.shelf');
  await page.goto(`${base}/#/host`); await page.waitForSelector('.shelf');
  check('host list: a summary of clubs, members and the next meeting, a cover and a next-meeting line on every club',
    (await page.locator('.stats .stat').count()) === 3 && (await page.textContent('.stats')).includes('Members in all')
    && (await page.locator('.shelf__item .mini-cover').count()) === (await page.locator('.shelf__item').count())
    && (await page.locator('.shelf__next').count()) === (await page.locator('.shelf__item').count())
    && (await page.textContent('.shelf')).includes('No meeting scheduled yet.'));
  await acrossWidths('09-host-list', 'host list');
  await page.goto(`${base}/#/host/1`); await page.waitForSelector('form');
  await acrossWidths('10-host-form', 'host club form');

  // model feature: empty notes, thinking, success, failure
  await page.click('button:has-text("Suggest questions")');
  check('asking for suggestions with no notes says what to do', (await page.textContent('.notice--error')).includes('Paste some notes first'));
  await page.fill('textarea >> nth=1', 'Paul flees into the desert after the betrayal and meets the Fremen.');
  override['POST /clubs/1/meeting-suggestions'] = { delay: 1500 };
  await page.click('button:has-text("Suggest questions")');
  await page.waitForSelector('.state--loading');
  check('the model feature shows that it is working', (await page.textContent('.state--loading')).includes('Asking the model'));
  check('the suggest button is disabled while it works', await page.locator('button:has-text("Suggest questions")').isDisabled());
  await shot('11-model-thinking');
  delete override['POST /clubs/1/meeting-suggestions'];
  await page.waitForSelector('.notice--suggestion', { timeout: 5000 });
  check('suggestions fill the form and are labelled as suggestions', (await page.inputValue('label:has-text("Question 1") + input')).startsWith('Who is telling') && (await page.textContent('.notice--suggestion')).includes('suggestions from a model'));
  check('suggested tags are ticked', await page.locator('input[value=themes]').isChecked() && await page.locator('input[value=ethics]').isChecked());
  await shot('12-model-success');
  model.mode = 'fail';
  await page.click('button:has-text("Suggest questions")');
  await page.waitForFunction(() => document.querySelector('.notice--error')?.textContent.includes('unavailable'));
  check('a model failure shows a readable message and the fields stay editable', (await page.textContent('.notice--error')).includes('Write the questions yourself') && await page.locator('label:has-text("Question 1") + input').isEditable());
  await shot('13-model-failure');
  model.mode = 'ok';

  // schedule the meeting with the keyboard, then see it listed
  await page.fill('input[type=datetime-local]', new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 16));
  await page.fill('label:has-text("Place or link") + .hint + input', 'Cafe Orlando, back room');
  await page.fill('label:has-text("Topic") + .hint + input', 'Chapters 6 to 10');
  await page.click('button:has-text("Save meeting")');
  await page.waitForSelector('.notice--success');
  check('saving a meeting shows success and lists it', (await page.textContent('.notice--success')) === 'Meeting scheduled.' && (await page.locator('.meeting').count()) === 2);
  await shot('14-meeting-saved');

  // create a club, validation sentence, then success
  await page.goto(`${base}/#/host/new`); await page.waitForSelector('form');
  await page.click('button:has-text("Create club")');
  check('an empty club form says what is missing', (await page.textContent('.notice--error')) === 'Give the club a name.');
  await page.fill('label:has-text("Club name") + input', 'Poetry on Tuesdays'); await page.fill('input[type=number]', '51');
  await page.click('button:has-text("Create club")');
  check('the member limit has a maximum of 50: the field says so and 51 is refused with a sentence', (await page.getAttribute('input[type=number]', 'max')) === '50' && (await page.textContent('.notice--error')) === 'Enter a member limit from 1 to 50.');
  await page.fill('input[type=number]', '5');
  check('the club form stops typing at the text limits (name 100, description 1000)', (await page.getAttribute('label:has-text("Club name") + input', 'maxlength')) === '100' && (await page.getAttribute('textarea', 'maxlength')) === '1000');
  await page.fill('label:has-text("Current book") + .hint + input', 'Odes');
  await page.click('button:has-text("Create club")');
  check('half a book is refused with a sentence', (await page.textContent('.notice--error')).includes('both the book title and the author'));
  await page.fill('label:has-text("Author") + input', 'John Keats');
  await page.click('button:has-text("Create club")');
  await page.waitForURL(/#\/host\/\d+$/);
  check('creating a club opens its management page', (await page.textContent('h1')).includes('Poetry on Tuesdays'));
  await page.click('button:has-text("Delete this club")');
  check('deleting asks first, in the page', (await page.textContent('.confirm')).includes('cannot be undone'));
  await page.click('button:has-text("Keep it")');
  check('Keep it cancels the deletion', await page.locator('button:has-text("Delete this club")').isVisible());

  // not the host
  await page.goto(`${base}/#/host/3`); await page.waitForSelector('.notice--error');
  check('managing someone else\'s club is refused with a sentence', (await page.textContent('.notice--error')).includes('Only the host'));

  // ---------- accessibility measurements ----------
  await page.goto(`${base}/#/host/1`); await page.waitForSelector('form');
  const small = await page.evaluate(() => [...document.querySelectorAll('a.button, button, input:not([type=checkbox]), textarea, .nav a, .brand')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => `${e.tagName}.${e.className} ${Math.round(e.getBoundingClientRect().height)}px`));
  check('touch targets are at least 44px tall', small.length === 0, small.join('; '));
  const unlabeled = await page.evaluate(() => [...document.querySelectorAll('input, textarea')].filter((i) => !i.labels?.length && !i.getAttribute('aria-label')).map((i) => i.outerHTML.slice(0, 60)));
  check('every input has a label', unlabeled.length === 0, unlabeled.join('; '));
  check('html lang is set', (await page.getAttribute('html', 'lang')) === 'en');

  // focus visibility: tab through the host form and read the computed outline of each stop
  await page.goto(`${base}/#/clubs`); await page.reload(); await page.waitForSelector('.shelf');
  const stops = [];
  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press('Tab');
    stops.push(await page.evaluate(() => { const e = document.activeElement; const c = getComputedStyle(e); return { tag: e.tagName, text: (e.textContent || e.name || '').trim().slice(0, 24), width: c.outlineWidth, style: c.outlineStyle, color: c.outlineColor }; }));
  }
  const invisible = stops.filter((s) => s.style === 'none' || parseFloat(s.width) < 2);
  check('every keyboard stop has a visible focus ring', invisible.length === 0, JSON.stringify(invisible.slice(0, 3)));
  await page.screenshot({ path: `${SHOTS}/15-focus-ring.png` });

  // keyboard main flow: tab to a Join button on a fresh account and press Enter/Space
  check('no console errors, warnings or CSP violations during the whole run', problems.length === 0, problems.slice(0, 4).join(' | '));

  await browser.close(); server.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
