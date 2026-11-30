// The shell: it works out who is signed in, draws the menu, and shows the screen for the address.
// Screens live at #/... addresses so the server needs no extra routes.

import { api, messageOf, setSignedOutHandler } from './api.js';
import { h } from './dom.js';
import { loadingView, errorView } from './views.js';
import { loginScreen } from './login.js';
import { clubsScreen, clubScreen, mineScreen } from './clubs.js';
import { calendarScreen } from './calendar.js';
import { hostScreen, hostFormScreen } from './host.js';
import { profileScreen } from './profile.js';
import { avatarEl } from './avatars.js';

const main = document.getElementById('main');
const nav = document.getElementById('nav');
const state = { user: null, config: { google: false, tags: [], maxCapacity: 50 } };

const routes = [
  { match: /^#\/login$/, public: true, screen: loginScreen },
  { match: /^#\/clubs$/, screen: clubsScreen },
  { match: /^#\/clubs\/(\d+)$/, screen: clubScreen },
  { match: /^#\/mine$/, screen: mineScreen },
  { match: /^#\/calendar$/, screen: calendarScreen },
  { match: /^#\/host$/, screen: hostScreen },
  { match: /^#\/host\/new$/, screen: hostFormScreen },
  { match: /^#\/host\/(\d+)$/, screen: hostFormScreen },
  { match: /^#\/profile$/, screen: profileScreen },
];

function navigate(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

const ctx = {
  get user() { return state.user; },
  get config() { return state.config; },
  setUser: (user) => { state.user = user; },
  // The person changed something about themselves: the menu shows the new name and avatar at once.
  userChanged: (user) => { state.user = user; drawNav(location.hash || '#/clubs'); },
  navigate,
  refresh: () => render(),
};

function drawNav(current) {
  if (!state.user) return nav.replaceChildren();
  const link = (hash, text) => h('a', { href: hash, 'aria-current': current === hash || current.startsWith(`${hash}/`) ? 'page' : null }, text);
  nav.replaceChildren(
    link('#/clubs', 'Open clubs'), link('#/mine', 'My shelf'), link('#/calendar', 'Calendar'), link('#/host', 'Host'), link('#/profile', 'Profile'),
    h('span', { class: 'who' }, avatarEl({ name: state.user.displayName, avatar: state.user.avatar }), state.user.displayName),
    h('button', { type: 'button', onclick: askToSignOut }, 'Sign out'));
}

// Signing out asks first, in a dialog the keyboard can use: Esc or "Stay signed in" cancels, and
// the safe choice has the focus when it opens.
function askToSignOut() {
  const dialog = h('dialog', { class: 'dialog', 'aria-labelledby': 'signout-title' },
    h('h2', { id: 'signout-title' }, 'Sign out?'),
    h('p', { class: 'muted' }, 'To get back in you will need your e-mail and password, or your Google account.'),
    h('div', { class: 'dialog__actions' },
      h('button', { class: 'button', type: 'button', autofocus: true, onclick: () => dialog.close() }, 'Stay signed in'),
      h('button', { class: 'button button--quiet', type: 'button', onclick: () => { dialog.close(); signOut(); } }, 'Yes, sign out')));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

async function signOut() {
  try {
    await api('POST', '/auth/logout');
  } catch {
    // Signing out locally is still right if the server could not be reached.
  }
  state.user = null;
  navigate('#/login');
}

let renderToken = 0;
// Until the visitor presses a key or clicks, nothing is focused: the skip link must stay the first Tab stop.
let interacted = false;
for (const type of ['keydown', 'pointerdown']) window.addEventListener(type, () => { interacted = true; }, { once: true, capture: true });
async function render() {
  const token = (renderToken += 1);
  const hash = location.hash || '#/clubs';
  const route = routes.find((r) => r.match.test(hash));

  if (!state.user && !(route && route.public)) return navigate('#/login');
  if (state.user && hash === '#/login') return navigate('#/clubs');
  drawNav(hash);

  if (!route) {
    document.title = 'Not found · Book Club Manager';
    main.replaceChildren(h('h1', { tabindex: '-1' }, 'Page not found'), h('p', {}, 'That page does not exist. '), h('a', { href: '#/clubs' }, 'Go to the open clubs'));
    return main.querySelector('h1').focus();
  }

  main.replaceChildren(loadingView());
  try {
    const params = hash.match(route.match).slice(1).map(Number);
    const { title, content } = await route.screen(ctx, ...params);
    if (token !== renderToken) return undefined;
    document.title = `${title} · Book Club Manager`;
    main.replaceChildren(content);
    if (interacted) content.querySelector('h1')?.focus();
  } catch (error) {
    if (token !== renderToken) return undefined;
    document.title = 'Something went wrong · Book Club Manager';
    main.replaceChildren(h('h1', { tabindex: '-1' }, 'Something went wrong'), errorView(messageOf(error), render));
    if (interacted) main.querySelector('h1').focus();
  }
  return undefined;
}

async function start() {
  setSignedOutHandler(() => { state.user = null; navigate('#/login'); });
  try {
    state.config = await api('GET', '/config');
  } catch {
    // Without the config the page still works: Google sign-in is simply not offered.
  }
  try {
    state.user = await api('GET', '/me');
  } catch {
    state.user = null;
  }
  window.addEventListener('hashchange', render);
  render();
}

start();
