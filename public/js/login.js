import { h, field } from './dom.js';
import { api, messageOf } from './api.js';
import { notice } from './views.js';

export function loginScreen(ctx) {
  let creating = false;
  const message = h('div', {});

  const name = field('Your name', (id) => h('input', { type: 'text', id, name: 'name', autocomplete: 'name' }), 'Optional. Other members see this.');
  const email = field('E-mail', (id) => h('input', { type: 'email', id, name: 'email', autocomplete: 'email', required: true }));
  const password = field('Password', (id, hint) =>
    h('input', { type: 'password', id, name: 'password', autocomplete: 'current-password', required: true, 'aria-describedby': hint }),
  'At least 8 characters when you create an account.');

  const signInTab = h('button', { class: 'button', type: 'button', 'aria-pressed': 'true', onclick: () => setMode(false) }, 'Sign in');
  const createTab = h('button', { class: 'button', type: 'button', 'aria-pressed': 'false', onclick: () => setMode(true) }, 'Create account');
  const submit = h('button', { class: 'button', type: 'submit' }, 'Sign in');

  function setMode(next) {
    creating = next;
    signInTab.setAttribute('aria-pressed', String(!next));
    createTab.setAttribute('aria-pressed', String(next));
    name.node.hidden = !next;
    password.input.autocomplete = next ? 'new-password' : 'current-password';
    submit.textContent = next ? 'Create account' : 'Sign in';
    message.replaceChildren();
  }

  const form = h('form', {
    class: 'form',
    novalidate: true,
    onsubmit: async (event) => {
      event.preventDefault();
      message.replaceChildren();
      if (!email.input.value.trim() || !password.input.value) {
        message.replaceChildren(notice('Enter your e-mail and your password.', 'error'));
        return;
      }
      if (!email.input.value.includes('@')) {
        message.replaceChildren(notice('That e-mail has no @ sign. Check it looks like name@example.com.', 'error'));
        email.input.focus();
        return;
      }
      submit.disabled = true;
      submit.textContent = creating ? 'Creating account…' : 'Signing in…';
      try {
        const body = { email: email.input.value, password: password.input.value };
        if (creating) body.displayName = name.input.value;
        ctx.setUser(await api('POST', creating ? '/auth/register' : '/auth/login', body));
        ctx.navigate('#/clubs');
      } catch (error) {
        message.replaceChildren(notice(messageOf(error), 'error'));
        submit.disabled = false;
        submit.textContent = creating ? 'Create account' : 'Sign in';
      }
    },
  }, h('div', { class: 'tabs' }, signInTab, createTab), name.node, email.node, password.node, message, submit);
  name.node.hidden = true;

  const google = ctx.config.google
    ? h('a', { class: 'button button--quiet', href: '/api/auth/google' }, 'Continue with Google')
    : h('p', { class: 'small muted' }, "Google sign-in isn't set up on this server. Use your e-mail and password.");

  const card = h('section', { class: 'card', 'aria-labelledby': 'card-title' },
    h('h2', { id: 'card-title', class: 'card__title' }, "Your reader's card"),
    h('p', { class: 'small muted' }, 'Sign in, or create a card in a few seconds.'),
    form,
    h('div', { class: 'card__alt stack-tight' }, h('h3', { class: 'small muted' }, 'Or use your Google account'), google));

  // A shelf of spines, drawn with CSS. It is decoration only, so screen readers skip it.
  const shelf = h('ul', { class: 'books', 'aria-hidden': 'true' }, Array.from({ length: 11 }, () => h('li', { class: 'books__spine' })));

  const facts = [
    ['Join a circle', 'Browse clubs that still have a place free and join with one click.'],
    ['Run your own', 'Set the member limit, choose the book and schedule every meeting.'],
    ['Start the conversation', 'Paste your notes and get discussion questions you can edit before you save.'],
  ];

  const content = h('div', { class: 'welcome' },
    h('div', { class: 'welcome__intro stack' },
      h('div', { class: 'stack-tight' },
        h('h1', { class: 'welcome__title', tabindex: '-1' }, 'Welcome to the reading room'),
        h('p', { class: 'lede' }, 'Sign in to join a book club or run your own.')),
      shelf,
      h('ul', { class: 'facts' }, facts.map(([title, text]) => h('li', {}, h('strong', {}, title), h('span', { class: 'muted' }, text))))),
    card);
  return { title: 'Sign in', content };
}
