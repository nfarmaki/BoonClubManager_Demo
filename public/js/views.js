// The four states every screen has: loading, empty, error and success.
// `loadInto` shows loading, then either the error (with a Try again button) or whatever render() returns.
// render() returns the empty state when there is nothing to show, and the content otherwise.

import { h } from './dom.js';
import { messageOf } from './api.js';

export const loadingView = (text = 'Loading…') =>
  h('p', { class: 'state state--loading', role: 'status' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), text);

// A shelf of book spines, drawn with CSS. Decoration only, so screen readers skip it.
export const shelfArt = (small = false) =>
  h('ul', { class: `books${small ? ' books--small' : ''}`, 'aria-hidden': 'true' }, Array.from({ length: 11 }, () => h('li', { class: 'books__spine' })));

export const emptyView = (title, text, action) =>
  h('div', { class: 'state state--empty' }, shelfArt(true), h('h2', {}, title), h('p', { class: 'muted' }, text), action ?? null);

export const errorView = (message, retry) =>
  h('div', { class: 'state state--error', role: 'alert' }, h('p', {}, message),
    retry ? h('button', { class: 'button button--quiet', type: 'button', onclick: retry }, 'Try again') : null);

export const notice = (text, kind = 'info') =>
  h('p', { class: `notice${kind === 'info' ? '' : ` notice--${kind}`}`, role: kind === 'error' ? 'alert' : 'status' }, text);

export async function loadInto(container, load, render) {
  container.replaceChildren(loadingView());
  try {
    const data = await load();
    container.replaceChildren(render(data));
  } catch (error) {
    container.replaceChildren(errorView(messageOf(error), () => loadInto(container, load, render)));
  }
}

export const spineClass = (id) => `spine spine--${id % 6}`;
