'use strict';

// Demo data for local development: four readers, six clubs, meetings spread over the coming weeks
// and two that already happened, so every screen (and the calendar) has something to show.
// It goes through the same services as the app, so every rule still applies. The app never runs
// it by itself: `npm run seed` does, and only outside production.

const repos = require('./data/repos');

const DEMO_PASSWORD = 'reading-room-1';
const READERS = [
  ['eleanor@demo.test', 'Eleanor'],
  ['marcus@demo.test', 'Marcus'],
  ['priya@demo.test', 'Priya'],
  ['tomas@demo.test', 'Tomas'],
];

// [host, club name, description, [title, author] or null, capacity, members, meetings]
// A meeting is [days from today, topic, place or link, questions, tags]; a negative day is the past.
const CLUBS = [
  ['Eleanor', 'Gothic Thursdays', 'Manderley, moors and unreliable narrators. We read one classic at a time and argue about who to trust.',
    ['Rebecca', 'Daphne du Maurier'], 8, ['Marcus', 'Priya'], [
      [-6, 'Chapters 1 to 6: arriving at Manderley', 'Library, reading room 2', ['Why does the narrator never get a first name?', 'What does the house want from her?'], ['characters', 'setting']],
      [2, 'Chapters 7 to 14: the ball', 'Library, reading room 2', ['Is Mrs Danvers a villain or a mourner?', 'What does the costume ball reveal?', 'Who is really in control?'], ['relationships', 'themes']],
      [16, 'The ending', 'Library, reading room 2', ['Does the ending feel earned?'], ['plot']],
    ]],
  ['Eleanor', 'Sand and Spice', 'Ecology, empire and religion in the desert. Newcomers welcome, spoilers are not.',
    ['Dune', 'Frank Herbert'], 6, ['Priya', 'Tomas'], [
      [9, 'Book One: Dune', 'Video call (link in the club chat)', ['Is Paul a hero?', 'What is the spice, really?', 'Why a desert?'], ['themes', 'history']],
      [23, 'Book Two: Muad\'Dib', 'Video call (link in the club chat)', [], ['ethics']],
    ]],
  ['Marcus', 'Slow Reads: Middlemarch', 'One long Victorian novel, twelve slow weeks. A small circle that is already full.',
    ['Middlemarch', 'George Eliot'], 3, ['Eleanor', 'Priya', 'Tomas'], [
      [4, 'Books 1 and 2', 'Cafe Orlando, back room', ['Which marriage in the book is the most honest?'], ['relationships', 'writing-style']],
      [19, 'Books 3 and 4', 'Cafe Orlando, back room', [], []],
    ]],
  ['Priya', 'Poetry on Tuesdays', 'We read a few poems aloud, then talk about what we heard. No homework.',
    ['Odes', 'John Keats'], 10, ['Marcus'], [
      [12, 'Ode to a Nightingale', 'Community centre, room B', ['What is the nightingale a symbol of?', 'Is the ending hopeful?'], ['themes', 'writing-style']],
    ]],
  ['Tomas', 'Crime and Coffee', 'Hard-boiled detectives and strong coffee. Saturday mornings.',
    ['The Big Sleep', 'Raymond Chandler'], 5, [], [
      [-13, 'Chapters 1 to 10', 'Cafe Orlando', [], ['plot']],
      [7, 'Chapters 11 to 20', 'Cafe Orlando', ['Does the plot even matter?'], ['plot', 'writing-style']],
    ]],
  ['Marcus', 'Science Fiction After Dark', 'Big ideas, small hours. The first meeting has not been scheduled yet.',
    ['The Left Hand of Darkness', 'Ursula K. Le Guin'], 12, ['Eleanor'], []],
];

async function seed({ db, services: s, now = () => new Date() }) {
  const emails = READERS.map(([email]) => email);
  if (await repos.users.findByEmail(db, emails[0])) return { seeded: false, password: DEMO_PASSWORD, emails };

  const today = now();
  // A time on the Nth day from today, in UTC so the data is the same wherever it is seeded.
  const at = (days) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + days, 18)).toISOString();

  const users = {};
  for (const [email, displayName] of READERS) {
    users[displayName] = await s.auth.register({ email, password: DEMO_PASSWORD, displayName });
  }

  for (const [host, name, description, [title, author], capacity, members, meetings] of CLUBS) {
    const book = await s.clubs.createBook(users[host].id, { title, author });
    const club = await s.clubs.createClub(users[host].id, { name, description, capacity, currentBookId: book.id });
    for (const member of members) await s.memberships.join(users[member].id, club.id);
    for (const [days, topic, placeOrLink, questions, tags] of meetings) {
      const meeting = { startsAt: at(days), topic, placeOrLink, questions, tags };
      // The API refuses meetings in the past; a history of earlier meetings goes in directly.
      if (days < 0) await repos.meetings.insert(db, { clubId: club.id, ...meeting });
      else await s.meetings.createMeeting(users[host].id, club.id, meeting);
    }
  }
  return { seeded: true, password: DEMO_PASSWORD, emails };
}

module.exports = { seed, DEMO_PASSWORD };
