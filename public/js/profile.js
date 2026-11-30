// The profile page: change the display name, pick an avatar, change (or first set) the password.
// Each part saves on its own and says what happened. The e-mail is shown but cannot be changed.

import { h, field, uid } from './dom.js';
import { api, messageOf } from './api.js';
import { notice } from './views.js';
import { avatarEl, iconSvg, ICONS, COLORS } from './avatars.js';

// Runs one save: the button says what is happening, then the result (or the reason it failed) appears under it.
async function save(button, slot, { label, busyLabel, run, done }) {
  slot.replaceChildren();
  button.disabled = true;
  button.textContent = busyLabel;
  try {
    const result = await run();
    slot.replaceChildren(notice(done, 'success'));
    return result;
  } catch (error) {
    slot.replaceChildren(notice(messageOf(error), 'error'));
    return undefined;
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

function section(title, ...children) {
  const id = uid('profile');
  return h('section', { class: 'card', 'aria-labelledby': id }, h('h2', { id, class: 'card__title' }, title), ...children);
}

function nameSection(ctx, user) {
  const limits = ctx.config.limits ?? {};
  const name = field('Display name', (id, hint) =>
    h('input', { type: 'text', id, name: 'displayName', autocomplete: 'name', maxlength: limits.displayName, value: user.displayName, 'aria-describedby': hint }),
  'Other members see this next to the clubs you host.');
  const button = h('button', { class: 'button', type: 'submit' }, 'Save name');
  const slot = h('div', {});
  const form = h('form', {
    class: 'form',
    novalidate: true,
    onsubmit: async (event) => {
      event.preventDefault();
      const updated = await save(button, slot, {
        label: 'Save name', busyLabel: 'Saving…', done: 'Name saved.',
        run: () => api('PATCH', '/me', { displayName: name.input.value }),
      });
      if (updated) { Object.assign(user, updated); name.input.value = updated.displayName; ctx.userChanged(user); }
    },
  }, name.node, button, slot);
  return section('Name', form);
}

function avatarSection(ctx, user) {
  const pick = { icon: user.avatar?.icon ?? null, color: user.avatar?.color ?? null };
  const preview = h('div', { class: 'profile__preview' });
  const iconButtons = Object.entries(ICONS).map(([key, [label]]) =>
    h('button', { class: 'picker__option', type: 'button', 'aria-label': label, title: label, 'aria-pressed': 'false', onclick: () => { pick.icon = key; sync(); } }, iconSvg(key)));
  const colorButtons = Object.entries(COLORS).map(([key, label]) =>
    h('button', { class: `picker__option picker__option--colour tint--${key}`, type: 'button', 'aria-label': label, title: label, 'aria-pressed': 'false', onclick: () => { pick.color = key; sync(); } }));

  function sync() {
    Object.keys(ICONS).forEach((key, i) => iconButtons[i].setAttribute('aria-pressed', String(pick.icon === key)));
    Object.keys(COLORS).forEach((key, i) => colorButtons[i].setAttribute('aria-pressed', String(pick.color === key)));
    const chosen = pick.icon && pick.color ? { icon: pick.icon, color: pick.color } : null;
    preview.replaceChildren(avatarEl({ name: user.displayName, avatar: chosen }, 'lg'),
      h('p', { class: 'small muted' }, chosen ? `${ICONS[pick.icon][0]}, ${COLORS[pick.color].toLowerCase()}` : 'Your initials, until you pick an icon and a colour.'));
  }
  sync();

  const slot = h('div', {});
  const apply = async (button, label, busyLabel, avatar, done) => {
    const updated = await save(button, slot, { label, busyLabel, done, run: () => api('PATCH', '/me', { avatar }) });
    if (updated) {
      Object.assign(user, updated);
      pick.icon = updated.avatar?.icon ?? null;
      pick.color = updated.avatar?.color ?? null;
      sync();
      ctx.userChanged(user);
    }
  };
  const saveButton = h('button', {
    class: 'button', type: 'button',
    onclick: () => {
      if (!pick.icon || !pick.color) return slot.replaceChildren(notice('Pick an icon and a colour first.', 'error'));
      return apply(saveButton, 'Save avatar', 'Saving…', { icon: pick.icon, color: pick.color }, 'Avatar saved.');
    },
  }, 'Save avatar');
  const clearButton = h('button', { class: 'button button--quiet', type: 'button', onclick: () => apply(clearButton, 'Use my initials', 'Saving…', null, 'Back to your initials.') }, 'Use my initials');

  return section('Avatar',
    preview,
    h('div', { class: 'picker', role: 'group', 'aria-label': 'Avatar icon' }, iconButtons),
    h('div', { class: 'picker', role: 'group', 'aria-label': 'Avatar colour' }, colorButtons),
    h('div', { class: 'profile__actions' }, saveButton, clearButton),
    slot);
}

// A person who signed up with Google has no password yet and may set a first one without a current one.
function passwordSection(ctx, user, firstNotice = null) {
  const limits = ctx.config.limits ?? {};
  const hadPassword = user.hasPassword;
  const current = hadPassword
    ? field('Current password', (id) => h('input', { type: 'password', id, name: 'currentPassword', autocomplete: 'current-password', maxlength: limits.passwordBytes }))
    : null;
  const next = field('New password', (id, hint) =>
    h('input', { type: 'password', id, name: 'newPassword', autocomplete: 'new-password', maxlength: limits.passwordBytes, 'aria-describedby': hint }),
  'At least 8 characters.');
  const label = hadPassword ? 'Change password' : 'Set password';
  const button = h('button', { class: 'button', type: 'submit' }, label);
  const slot = h('div', {}, firstNotice);
  const result = section(hadPassword ? 'Change password' : 'Set a password',
    hadPassword ? null : h('p', { class: 'small muted' }, 'You signed in with Google. A password lets you sign in with your e-mail as well.'),
    h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: async (event) => {
        event.preventDefault();
        const body = { newPassword: next.input.value };
        if (current) body.currentPassword = current.input.value;
        await save(button, slot, { label, busyLabel: 'Saving…', done: hadPassword ? 'Password changed.' : 'Password set.', run: () => api('POST', '/me/password', body) });
        if (slot.querySelector('.notice--error')) return;
        if (hadPassword) {
          if (current) current.input.value = '';
          next.input.value = '';
        } else {
          user.hasPassword = true;
          result.replaceWith(passwordSection(ctx, user, notice('Password set.', 'success')));
        }
      },
    }, current?.node, next.node, button, slot));
  return result;
}

function signInSection(user) {
  const methods = [user.hasPassword ? 'e-mail and password' : null, user.providers?.includes('google') ? 'Google' : null].filter(Boolean);
  return section('Sign-in',
    h('dl', { class: 'facts-list' },
      h('div', {}, h('dt', {}, 'E-mail'), h('dd', {}, user.email)),
      h('div', {}, h('dt', {}, 'Ways to sign in'), h('dd', {}, methods.join(' and ') || 'None yet'))),
    h('p', { class: 'small muted' }, "Your e-mail can't be changed here. It is how your Google account and your password are tied to the same person."));
}

export async function profileScreen(ctx) {
  const user = await api('GET', '/me');
  ctx.userChanged(user);
  const content = h('div', { class: 'stack' },
    h('div', { class: 'page-title' },
      h('h1', { tabindex: '-1' }, 'Your profile'),
      h('p', { class: 'lede' }, 'Change how other readers see you, and keep your account safe.')),
    h('div', { class: 'profile' },
      nameSection(ctx, user), avatarSection(ctx, user), passwordSection(ctx, user), signInSection(user)));
  return { title: 'Profile', content };
}
