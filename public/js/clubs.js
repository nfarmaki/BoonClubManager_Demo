import { h, field, announce } from './dom.js';
import { api, ApiError } from './api.js';
import { loadInto, emptyView, notice, spineClass } from './views.js';
import { clubRow, joinClub, leaveClub, meetingCard, placesText, bookLine, seats, stats, nextUp } from './shared.js';

// "Open clubs": every club that still has a free place, with a summary and a search.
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
    const results = h('div', {});
    const search = field('Find a club', (id, hint) => h('input', { type: 'search', id, autocomplete: 'off', 'aria-describedby': hint }), 'Search by club, book, author or host.');

    const controlFor = (club) => {
      if (club.host_id === ctx.user.id) return h('p', { class: 'small muted' }, 'You host this club');
      if (joined.has(club.id)) return h('p', { class: 'small muted' }, "You're a member");
      return joinClub(club, () => loadInto(list, load, render));
    };

    const draw = (announceCount) => {
      const query = search.input.value.trim();
      const needle = query.toLowerCase();
      const shown = clubs.filter((c) => [c.name, c.book_title, c.book_author, c.host_name, c.description].some((v) => v && v.toLowerCase().includes(needle)));
      results.replaceChildren(shown.length === 0
        ? emptyView('No club matches that', `Nothing found for “${query}”. Try a book title or the host's name.`)
        : h('ul', { class: 'shelf' }, shown.map((club) => clubRow(club, controlFor(club)))));
      if (announceCount) announce(`${shown.length} ${shown.length === 1 ? 'club' : 'clubs'} shown.`);
    };
    search.input.addEventListener('input', () => draw(true));
    draw(false);

    return h('div', { class: 'stack' },
      stats([[clubs.length, 'Clubs with room'], [clubs.reduce((n, c) => n + c.free_places, 0), 'Places free'], [joined.size, 'Clubs you belong to']]),
      search.node,
      results);
  };

  loadInto(list, load, render);
  return { title: 'Open clubs', content };
}

// A book cover: a coloured binding with the title on a label.
function cover(club) {
  if (!club.book_title) return h('div', { class: 'cover cover--blank spine spine--0', 'aria-hidden': 'true' }, h('p', { class: 'cover__label muted' }, 'No book chosen yet'));
  return h('div', { class: `cover ${spineClass(club.id)}`, role: 'img', 'aria-label': `Book: ${club.book_title} by ${club.book_author}` },
    h('div', { class: 'cover__label' }, h('p', { class: 'cover__title' }, club.book_title), h('p', { class: 'small muted' }, club.book_author)));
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
      h('p', { class: 'book' }, bookLine(club))),
    h('div', { class: 'detail' },
      h('div', { class: 'detail__main stack' },
        club.description ? h('p', { class: 'detail__about' }, club.description) : null,
        control,
        h('h2', { class: 'section-title' }, 'Upcoming meetings'),
        meetingsView),
      h('aside', { class: 'detail__aside stack', 'aria-label': 'About this club' },
        cover(club),
        h('dl', { class: 'facts-list' },
          h('div', {}, h('dt', {}, 'Host'), h('dd', {}, club.host_name)),
          h('div', {}, h('dt', {}, 'Places'), h('dd', {}, seats(club), h('span', { class: 'small' }, placesText(club))))))));
  return { title: club.name, content };
}

// "My shelf": the clubs I have joined and the meetings coming up in my clubs.
export function mineScreen(ctx) {
  const clubsSlot = h('div', {});
  const meetingsSlot = h('div', {});
  const nextSlot = h('div', {});
  const content = h('div', { class: 'stack' },
    h('div', { class: 'page-title' },
      h('h1', { tabindex: '-1' }, 'My shelf'),
      h('p', { class: 'lede' }, 'The clubs you belong to, and what is coming up.')),
    nextSlot,
    h('h2', { class: 'section-title' }, 'Clubs I have joined'), clubsSlot,
    h('h2', { class: 'section-title' }, 'Coming up'), meetingsSlot);

  const upcomingOf = (calendar) => calendar.filter((m) => new Date(m.starts_at) > new Date());

  const refresh = () => {
    loadInto(clubsSlot, () => api('GET', '/me/clubs'), renderClubs);
    loadInto(nextSlot, () => api('GET', '/me/calendar'), (calendar) => {
      const upcoming = upcomingOf(calendar);
      return upcoming.length === 0 ? h('div', {}) : nextUp(upcoming[0]);
    });
    loadInto(meetingsSlot, () => api('GET', '/me/calendar'), renderMeetings);
  };

  const renderClubs = (clubs) => {
    if (clubs.length === 0) {
      return emptyView("You haven't joined a club yet", 'Browse the open clubs and pick one that suits you.',
        h('a', { class: 'button', href: '#/clubs' }, 'Browse open clubs'));
    }
    return h('div', { class: 'stack' },
      stats([[clubs.length, 'Clubs joined']]),
      h('ul', { class: 'shelf' }, clubs.map((club) => clubRow(club, leaveClub(club, ctx.user, refresh)))));
  };

  const renderMeetings = (calendar) => {
    const upcoming = upcomingOf(calendar);
    if (upcoming.length === 0) {
      return emptyView('Nothing scheduled', 'When a host schedules a meeting in one of your clubs it appears here, and on the calendar.',
        h('a', { class: 'button button--quiet', href: '#/calendar' }, 'Open the calendar'));
    }
    return h('ul', { class: 'meetings' }, upcoming.map((m) => meetingCard(m, { clubName: m.club_name })));
  };

  refresh();
  return { title: 'My shelf', content };
}
