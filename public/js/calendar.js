// The calendar: a month of meetings for the clubs I host or have joined.
// Wide screens get a month grid; narrow ones get the same meetings as a list, because seven
// columns do not fit a phone. Both are in the page and CSS shows the one that fits.

import { h, announce } from './dom.js';
import { api } from './api.js';
import { loadInto } from './views.js';
import { meetingCard } from './shared.js';

const monthTitle = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const monthStart = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
const roleText = (role) => (role === 'host' ? 'You host this club' : 'You are a member');

// Weeks start on Monday. The grid always shows whole weeks.
function gridDays(first) {
  const offset = (first.getDay() + 6) % 7;
  const total = Math.ceil((offset + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7) * 7;
  return Array.from({ length: total }, (_, i) => new Date(first.getFullYear(), first.getMonth(), 1 - offset + i));
}

function eventLink(meeting) {
  const past = Date.parse(meeting.starts_at) < Date.now();
  return h('a', {
    class: `cal__event cal__event--${meeting.role}${past ? ' cal__event--past' : ''}`,
    href: `#/clubs/${meeting.club_id}`,
    title: `${meeting.topic}, ${meeting.place_or_link}`,
  },
  h('span', { class: 'visually-hidden' }, `${roleText(meeting.role)}: `),
  h('span', { class: 'cal__time' }, clock.format(new Date(meeting.starts_at))),
  h('span', { class: 'cal__club' }, meeting.club_name));
}

export function calendarScreen() {
  let view = monthStart(new Date());
  let meetings = [];

  const title = h('h2', { class: 'cal__title' });
  const board = h('div', {});
  const todayButton = h('button', { class: 'button button--quiet', type: 'button', onclick: () => { view = monthStart(new Date()); draw(); } }, 'Today');
  const move = (by) => () => { view = new Date(view.getFullYear(), view.getMonth() + by, 1); draw(); };
  const bar = h('div', { class: 'cal__bar' }, title,
    h('div', { class: 'cal__nav' },
      h('button', { class: 'button button--quiet', type: 'button', onclick: move(-1) }, 'Previous month'),
      todayButton,
      h('button', { class: 'button button--quiet', type: 'button', onclick: move(1) }, 'Next month')));

  function draw() {
    title.textContent = monthTitle.format(view);
    const days = gridDays(view);
    const byDay = new Map();
    for (const m of meetings) {
      const key = dayKey(new Date(m.starts_at));
      byDay.set(key, [...(byDay.get(key) ?? []), m]);
    }
    const inMonth = meetings.filter((m) => {
      const d = new Date(m.starts_at);
      return d.getFullYear() === view.getFullYear() && d.getMonth() === view.getMonth();
    });
    const todayKey = dayKey(new Date());

    const grid = h('div', { class: 'cal__grid' },
      Array.from({ length: 7 }, (_, i) => h('div', { class: 'cal__dow' }, weekday.format(new Date(2024, 0, 1 + i)))),
      days.map((day) => h('div', {
        class: `cal__day${day.getMonth() === view.getMonth() ? '' : ' cal__day--outside'}${dayKey(day) === todayKey ? ' cal__day--today' : ''}`,
        'aria-current': dayKey(day) === todayKey ? 'date' : null,
      },
      h('span', { class: 'cal__date' }, h('span', { class: 'visually-hidden' }, weekdayLong.format(day)), h('span', { 'aria-hidden': 'true' }, String(day.getDate()))),
      // Days from the neighbouring months only pad out the week: their meetings show in their own month.
      day.getMonth() === view.getMonth() ? (byDay.get(dayKey(day)) ?? []).map(eventLink) : null)));

    const agenda = inMonth.length === 0
      ? h('p', { class: 'cal__none muted' }, 'No meetings this month.')
      : h('ol', { class: 'meetings cal__agenda' }, inMonth.map((m) => meetingCard(m, {
        clubName: m.club_name,
        extra: h('p', { class: 'small' }, h('strong', {}, roleText(m.role)), ' ', h('a', { href: `#/clubs/${m.club_id}` }, 'Open the club')),
      })));

    board.replaceChildren(...[grid, inMonth.length === 0 ? h('p', { class: 'cal__none cal__none--grid muted' }, 'No meetings this month.') : null, agenda].filter(Boolean));
    announce(`${monthTitle.format(view)}: ${inMonth.length} ${inMonth.length === 1 ? 'meeting' : 'meetings'}.`);
  }

  const legend = h('ul', { class: 'cal__legend small', 'aria-label': 'Legend' },
    h('li', {}, h('span', { class: 'cal__key cal__key--host', 'aria-hidden': 'true' }), 'A club you host'),
    h('li', {}, h('span', { class: 'cal__key cal__key--member', 'aria-hidden': 'true' }), 'A club you have joined'));

  const slot = h('div', {});
  const content = h('div', { class: 'stack' },
    h('div', { class: 'page-title' },
      h('h1', { tabindex: '-1' }, 'Calendar'),
      h('p', { class: 'lede' }, 'Every meeting in the clubs you host or have joined.')),
    slot);

  loadInto(slot, () => api('GET', '/me/calendar'), (data) => {
    meetings = data;
    draw();
    return h('div', { class: 'stack' }, legend, bar, board);
  });
  return { title: 'Calendar', content };
}
