// Small pieces more than one screen uses: a club row on the shelf, a meeting card, and a button
// that shows it is working and shows when it failed.

import { h, formatWhen, announce } from './dom.js';
import { api, messageOf } from './api.js';
import { notice, spineClass } from './views.js';

export const freePlaces = (club) => club.capacity - club.member_count;

export const placesText = (club) =>
  `${freePlaces(club)} of ${club.capacity} ${club.capacity === 1 ? 'place' : 'places'} free`;

export const bookLine = (club) => (club.book_title ? `Reading ${club.book_title} by ${club.book_author}` : 'No book chosen yet');

// A button that runs an action. While it runs the button is disabled and says what is happening;
// if the action fails the reason is shown next to it and the button works again.
export function actionButton({ label, busyLabel, kind = '', run, onDone }) {
  const slot = h('div', {});
  const button = h('button', {
    class: `button ${kind}`.trim(),
    type: 'button',
    onclick: async () => {
      button.disabled = true;
      button.textContent = busyLabel;
      slot.replaceChildren();
      try {
        onDone(await run());
      } catch (error) {
        slot.replaceChildren(notice(messageOf(error), 'error'));
        button.disabled = false;
        button.textContent = label;
      }
    },
  }, label);
  return h('div', { class: 'stack-tight' }, button, slot);
}

export const joinClub = (club, onDone) =>
  actionButton({
    label: 'Join this club',
    busyLabel: 'Joining…',
    run: () => api('POST', `/clubs/${club.id}/members`),
    onDone: () => {
      announce(`You joined ${club.name}.`);
      onDone();
    },
  });

export const leaveClub = (club, user, onDone) =>
  actionButton({
    label: 'Leave club',
    busyLabel: 'Leaving…',
    kind: 'button--quiet',
    run: () => api('DELETE', `/clubs/${club.id}/members/${user.id}`),
    onDone: () => {
      announce(`You left ${club.name}.`);
      onDone();
    },
  });

// One club on the shelf. `control` is whatever the screen offers for it (join, leave, manage).
export function clubRow(club, control) {
  return h('li', { class: 'shelf__item' },
    h('span', { class: spineClass(club.id), 'aria-hidden': 'true' }),
    h('div', { class: 'shelf__body' },
      h('div', { class: 'shelf__text' },
        h('h2', { class: 'shelf__title' }, h('a', { href: `#/clubs/${club.id}` }, club.name)),
        h('p', { class: 'book' }, bookLine(club)),
        h('p', { class: 'small muted' }, placesText(club))),
      control));
}

export function meetingCard(meeting, { extra, clubName } = {}) {
  return h('li', { class: 'meeting' },
    h('p', { class: 'meeting__when' }, formatWhen(meeting.starts_at)),
    clubName ? h('p', { class: 'small muted' }, clubName) : null,
    h('h3', {}, meeting.topic),
    h('p', { class: 'small muted' }, meeting.place_or_link),
    meeting.questions.length ? h('ol', { class: 'questions', 'aria-label': 'Discussion questions' }, meeting.questions.map((q) => h('li', {}, q))) : null,
    meeting.tags.length ? h('ul', { class: 'tags', 'aria-label': 'Tags' }, meeting.tags.map((t) => h('li', { class: 'tag' }, t))) : null,
    extra ?? null);
}
