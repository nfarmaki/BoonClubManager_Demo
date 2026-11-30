// Small pieces more than one screen uses: a club row on the shelf, a meeting card, a row of seats,
// a block of figures, and a button that shows it is working and shows when it failed.

import { h, formatWhen, announce } from './dom.js';
import { api, messageOf } from './api.js';
import { notice, spineClass } from './views.js';
import { hostAvatar } from './avatars.js';

export const freePlaces = (club) => club.capacity - club.member_count;

export const placesText = (club) =>
  `${freePlaces(club)} of ${club.capacity} ${club.capacity === 1 ? 'place' : 'places'} free`;

export const bookLine = (club) => (club.book_title ? `Reading ${club.book_title} by ${club.book_author}` : 'No book chosen yet');

// One round seat per place, filled for each member. Big clubs are drawn as at most twelve seats.
export function seats(club) {
  const shown = Math.min(club.capacity, 12);
  const taken = Math.round((Math.min(club.member_count, club.capacity) / club.capacity) * shown);
  return h('ul', { class: 'seats', 'aria-hidden': 'true' }, Array.from({ length: shown }, (_, i) => h('li', { class: i < taken ? 'seat seat--taken' : 'seat' })));
}

// A row of big figures: [[12, 'Clubs'], ...]. The label comes first for screen readers.
export const stats = (items) =>
  h('dl', { class: 'stats' }, items.map(([value, label]) => h('div', { class: 'stat' }, h('dt', {}, label), h('dd', {}, String(value)))));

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

// The book's cover, small. The book is also named in words beside it, so this is decoration.
const miniCover = (club) =>
  h('div', { class: `mini-cover ${spineClass(club.id)}`, 'aria-hidden': 'true' },
    h('div', { class: 'mini-cover__label' }, h('p', { class: 'mini-cover__title' }, club.book_title || 'No book yet')));

// One club on the shelf. `control` is whatever the screen offers for it (join, leave, manage);
// `note` is an optional line under the seats, such as the next meeting.
export function clubRow(club, control, note = null) {
  return h('li', { class: 'shelf__item' },
    miniCover(club),
    h('div', { class: 'shelf__body' },
      h('div', { class: 'shelf__text' },
        h('h2', { class: 'shelf__title' }, h('a', { href: `#/clubs/${club.id}` }, club.name)),
        h('p', { class: 'book' }, bookLine(club)),
        club.description ? h('p', { class: 'shelf__about' }, club.description) : null,
        h('p', { class: 'small muted byline' }, hostAvatar(club), `Hosted by ${club.host_name}`),
        h('div', { class: 'shelf__seats' }, seats(club), h('span', { class: 'small muted' }, placesText(club))),
        note),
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

const monthShort = new Intl.DateTimeFormat(undefined, { month: 'short' });

// The next meeting, on a tear-off calendar leaf.
export function nextUp(meeting) {
  const date = new Date(meeting.starts_at);
  return h('section', { class: 'next', 'aria-labelledby': 'next-title' },
    h('div', { class: 'leaf', 'aria-hidden': 'true' }, h('span', { class: 'leaf__month' }, monthShort.format(date)), h('span', { class: 'leaf__day' }, String(date.getDate()))),
    h('div', { class: 'stack-tight' },
      h('h2', { id: 'next-title', class: 'small muted' }, 'Next up'),
      h('p', { class: 'next__topic' }, meeting.topic),
      h('p', {}, h('a', { href: `#/clubs/${meeting.club_id}` }, meeting.club_name)),
      h('p', { class: 'small muted' }, formatWhen(meeting.starts_at)),
      h('p', { class: 'small muted' }, meeting.place_or_link)));
}
