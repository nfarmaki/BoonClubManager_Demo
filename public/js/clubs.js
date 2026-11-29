import { h } from './dom.js';
import { api, ApiError } from './api.js';
import { loadInto, emptyView, notice } from './views.js';
import { clubRow, joinClub, leaveClub, meetingCard, placesText, bookLine } from './shared.js';

// "Open clubs": every club that still has a free place.
export function clubsScreen(ctx) {
  const list = h('div', {});
  const content = h('div', { class: 'stack' },
    h('div', { class: 'page-title' },
      h('h1', { tabindex: '-1' }, 'Open clubs'),
      h('p', { class: 'lede' }, 'Reading circles with a place free. Join one, or host your own.')),
    list);

  const load = async () => {
    const [clubs, mine] = await Promise.all([api('GET', '/clubs'), api('GET', '/me/clubs')]);
    return { clubs, joined: new Set(mine.map((c) => c.id)) };
  };

  const render = ({ clubs, joined }) => {
    if (clubs.length === 0) {
      return emptyView('No open clubs right now', 'Every club is full, or none has been created yet. You can start one yourself.',
        h('a', { class: 'button', href: '#/host/new' }, 'Start a club'));
    }
    return h('ul', { class: 'shelf' }, clubs.map((club) => {
      let control;
      if (club.host_id === ctx.user.id) control = h('p', { class: 'small muted' }, 'You host this club');
      else if (joined.has(club.id)) control = h('p', { class: 'small muted' }, "You're a member");
      else control = joinClub(club, () => loadInto(list, load, render));
      return clubRow(club, control);
    }));
  };

  loadInto(list, load, render);
  return { title: 'Open clubs', content };
}

// One club: its book, its places, and (for the host and members) its meetings.
export async function clubScreen(ctx, id) {
  const club = await api('GET', `/clubs/${id}`);
  const mine = await api('GET', '/me/clubs');
  const isHost = club.host_id === ctx.user.id;
  const isMember = mine.some((c) => c.id === club.id);

  let meetings = null;
  try {
    meetings = await api('GET', `/clubs/${club.id}/meetings`);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 403) throw error;
  }

  let control;
  if (isHost) control = h('a', { class: 'button', href: `#/host/${club.id}` }, 'Manage this club');
  else if (isMember) control = leaveClub(club, ctx.user, ctx.refresh);
  else control = joinClub(club, ctx.refresh);

  const upcoming = (meetings ?? []).filter((m) => new Date(m.starts_at) > new Date());
  let meetingsView;
  if (meetings === null) meetingsView = notice('Join this club to see its meetings.');
  else if (upcoming.length === 0) meetingsView = emptyView('No meetings yet', "The host hasn't scheduled a discussion. Check back soon.");
  else meetingsView = h('ul', { class: 'meetings' }, upcoming.map((m) => meetingCard(m)));

  const content = h('div', { class: 'stack' },
    h('div', { class: 'page-title' },
      h('h1', { tabindex: '-1' }, club.name),
      h('p', { class: 'book' }, bookLine(club)),
      h('p', { class: 'small muted' }, placesText(club))),
    club.description ? h('p', {}, club.description) : null,
    control,
    h('h2', { class: 'section-title' }, 'Upcoming meetings'),
    meetingsView);
  return { title: club.name, content };
}

// "My shelf": the clubs I have joined and the meetings coming up in them.
export function mineScreen(ctx) {
  const clubsSlot = h('div', {});
  const meetingsSlot = h('div', {});
  const content = h('div', { class: 'stack' },
    h('div', { class: 'page-title' },
      h('h1', { tabindex: '-1' }, 'My shelf'),
      h('p', { class: 'lede' }, 'The clubs you belong to, and what is coming up.')),
    h('h2', { class: 'section-title' }, 'Clubs I have joined'), clubsSlot,
    h('h2', { class: 'section-title' }, 'Coming up'), meetingsSlot);

  const loadClubs = () => api('GET', '/me/clubs');
  const loadMeetings = async () => {
    const [meetings, clubs] = await Promise.all([api('GET', '/me/meetings'), api('GET', '/me/clubs')]);
    return { meetings, names: new Map(clubs.map((c) => [c.id, c.name])) };
  };

  const refresh = () => {
    loadInto(clubsSlot, loadClubs, renderClubs);
    loadInto(meetingsSlot, loadMeetings, renderMeetings);
  };

  const renderClubs = (clubs) => {
    if (clubs.length === 0) {
      return emptyView("You haven't joined a club yet", 'Browse the open clubs and pick one that suits you.',
        h('a', { class: 'button', href: '#/clubs' }, 'Browse open clubs'));
    }
    return h('ul', { class: 'shelf' }, clubs.map((club) => clubRow(club, leaveClub(club, ctx.user, refresh))));
  };

  const renderMeetings = ({ meetings, names }) => {
    if (meetings.length === 0) return emptyView('Nothing scheduled', 'When a host schedules a meeting in one of your clubs it appears here.');
    return h('ul', { class: 'meetings' }, meetings.map((m) => meetingCard(m, { clubName: names.get(m.club_id) })));
  };

  refresh();
  return { title: 'My shelf', content };
}
