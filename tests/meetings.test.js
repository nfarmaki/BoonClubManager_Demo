'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, thrown } = require('./helpers');

const meeting = (over = {}) => ({ startsAt: '2026-12-10T18:00:00Z', placeOrLink: 'Library room 2', topic: 'Chapters 1-3', ...over });

async function withClub() {
  const ctx = await setup();
  const club = await ctx.s.clubs.createClub(ctx.alice.id, { name: 'Test club', capacity: 5 });
  return { ...ctx, club };
}

test('AC-16 the host schedules, edits and deletes a meeting', async () => {
  const { s, alice, club } = await withClub();
  const created = await s.meetings.createMeeting(alice.id, club.id, meeting({ questions: [' Who is right? '], tags: ['themes', 'themes'] }));
  assert.deepEqual(created.questions, ['Who is right?']);
  assert.deepEqual(created.tags, ['themes']);
  const updated = await s.meetings.updateMeeting(alice.id, created.id, meeting({ topic: 'Chapters 4-6' }));
  assert.equal(updated.topic, 'Chapters 4-6');
  await s.meetings.deleteMeeting(alice.id, created.id);
  assert.equal((await thrown(() => s.meetings.deleteMeeting(alice.id, created.id))).status, 404);
});

test('AC-16 a non-host gets 403 and nothing changes', async () => {
  const { db, s, alice, bob, club } = await withClub();
  assert.equal((await thrown(() => s.meetings.createMeeting(bob.id, club.id, meeting()))).status, 403);
  const created = await s.meetings.createMeeting(alice.id, club.id, meeting());
  assert.equal((await thrown(() => s.meetings.updateMeeting(bob.id, created.id, meeting({ topic: 'Hijacked' })))).status, 403);
  assert.equal((await thrown(() => s.meetings.deleteMeeting(bob.id, created.id))).status, 403);
  assert.equal((await db.get('SELECT topic FROM meetings WHERE id = ?', [created.id])).topic, 'Chapters 1-3');
  assert.equal((await thrown(() => s.meetings.createMeeting(alice.id, 999, meeting()))).status, 404);
});

test('AC-16 invalid meeting input is rejected with 400', async () => {
  const { s, alice, club } = await withClub();
  const bad = [
    { startsAt: 'not a date' },
    { topic: ' ' },
    { placeOrLink: '' },
    { questions: 'one' },
    { questions: [''] },
    { questions: new Array(11).fill('q') },
    { tags: ['not-a-tag'] },
    { tags: ['themes', 'plot', 'setting'] },
  ];
  for (const over of bad) {
    assert.equal((await thrown(() => s.meetings.createMeeting(alice.id, club.id, meeting(over)))).status, 400, JSON.stringify(over));
  }
});

test('AC-17 a member sees only future meetings from joined clubs, soonest first', async () => {
  const { db, s, alice, bob, club } = await withClub();
  const other = await s.clubs.createClub(alice.id, { name: 'Not joined', capacity: 5 });
  await s.memberships.join(bob.id, club.id);
  await s.meetings.createMeeting(alice.id, club.id, meeting({ startsAt: '2026-12-20T18:00:00Z', topic: 'Later' }));
  await s.meetings.createMeeting(alice.id, club.id, meeting({ startsAt: '2026-12-05T18:00:00Z', topic: 'Sooner' }));
  await s.meetings.createMeeting(alice.id, other.id, meeting({ topic: 'Other club' }));
  // A meeting that has already happened is inserted directly: the service refuses to create one.
  await db.run("INSERT INTO meetings (club_id, starts_at, place_or_link, topic) VALUES (?, '2026-11-01T18:00:00.000Z', 'x', 'Past')", [club.id]);
  assert.deepEqual((await s.meetings.listUpcomingForUser(bob.id)).map((m) => m.topic), ['Sooner', 'Later']);
  assert.deepEqual(await s.meetings.listUpcomingForUser(alice.id), []);
});

test('AC-18 scheduling a meeting that starts in the past returns 400', async () => {
  const { s, alice, club } = await withClub();
  assert.equal((await thrown(() => s.meetings.createMeeting(alice.id, club.id, meeting({ startsAt: '2026-11-30T10:00:00Z' })))).status, 400);
  assert.equal((await thrown(() => s.meetings.createMeeting(alice.id, club.id, meeting({ startsAt: '2026-12-01T10:00:00Z' })))).status, 400);
});

test('AC-48 a club\'s meetings are visible to its host and members only, soonest first', async () => {
  const { s, alice, bob, carol, club } = await withClub();
  await s.memberships.join(bob.id, club.id);
  await s.meetings.createMeeting(alice.id, club.id, meeting({ startsAt: '2026-12-20T18:00:00Z', topic: 'Later', questions: ['Why?'], tags: ['plot'] }));
  await s.meetings.createMeeting(alice.id, club.id, meeting({ startsAt: '2026-12-05T18:00:00Z', topic: 'Sooner' }));
  for (const who of [alice, bob]) {
    assert.deepEqual((await s.meetings.listForClub(who.id, club.id)).map((m) => m.topic), ['Sooner', 'Later']);
  }
  assert.deepEqual((await s.meetings.listForClub(alice.id, club.id))[1].questions, ['Why?']);
  assert.equal((await thrown(() => s.meetings.listForClub(carol.id, club.id))).status, 403);
  assert.equal((await thrown(() => s.meetings.listForClub(alice.id, 999))).status, 404);
});

test('AC-55 the calendar lists past and future meetings of the clubs a user hosts or has joined, with their role, and nobody else\'s', async () => {
  const { db, s, alice, bob, carol } = await setup();
  const mine = await s.clubs.createClub(alice.id, { name: 'Alice club', capacity: 5 });
  const other = await s.clubs.createClub(bob.id, { name: 'Bob club', capacity: 5 });
  const secret = await s.clubs.createClub(carol.id, { name: 'Carol club', capacity: 5 });
  await s.memberships.join(alice.id, other.id);
  await s.meetings.createMeeting(alice.id, mine.id, meeting({ startsAt: '2026-12-20T18:00:00Z', topic: 'Hosted later' }));
  await s.meetings.createMeeting(bob.id, other.id, meeting({ startsAt: '2026-12-05T18:00:00Z', topic: 'Joined sooner', tags: ['plot'] }));
  await s.meetings.createMeeting(carol.id, secret.id, meeting({ topic: 'Not for Alice' }));
  // A meeting that already happened: the API refuses to create one, so it goes in through the data layer.
  await db.run("INSERT INTO meetings (club_id, starts_at, place_or_link, topic, questions, tags) VALUES (?, '2026-11-10T18:00:00.000Z', 'Library', 'Already happened', '[]', '[]')", [mine.id]);

  const calendar = await s.meetings.listCalendar(alice.id);
  assert.deepEqual(calendar.map((m) => [m.topic, m.role, m.club_name]), [
    ['Already happened', 'host', 'Alice club'],
    ['Joined sooner', 'member', 'Bob club'],
    ['Hosted later', 'host', 'Alice club'],
  ]);
  assert.deepEqual(calendar[1].tags, ['plot']);
  assert.deepEqual((await s.meetings.listCalendar(carol.id)).map((m) => m.topic), ['Not for Alice']);
});

test('AC-57 the demo seed fills a database through the services, with a full club, past meetings and a calendar, and a second run adds nothing', async () => {
  const { openDb } = require('../src/data/db');
  const { createServices } = require('../src/services');
  const { seed, DEMO_PASSWORD } = require('../src/seed');
  const { fakeHasher, NOW } = require('./helpers');
  const db = await openDb(':memory:');
  const s = createServices({ db, hasher: fakeHasher, now: () => NOW });

  const first = await seed({ db, services: s, now: () => NOW });
  assert.equal(first.seeded, true);
  assert.equal(first.emails.length, 4);

  const eleanor = await s.auth.login({ email: 'eleanor@demo.test', password: DEMO_PASSWORD });
  const open = await s.clubs.listOpenClubs();
  assert.equal(open.length, 5, 'six clubs, one of them full');
  assert.ok(!open.some((c) => c.name === 'Slow Reads: Middlemarch'));
  const calendar = await s.meetings.listCalendar(eleanor.id);
  assert.ok(calendar.some((m) => m.role === 'host') && calendar.some((m) => m.role === 'member'));
  assert.ok(calendar.some((m) => Date.parse(m.starts_at) < NOW.getTime()), 'has a meeting in the past');
  assert.ok(calendar.some((m) => Date.parse(m.starts_at) > NOW.getTime()), 'has a meeting in the future');

  const second = await seed({ db, services: s, now: () => NOW });
  assert.equal(second.seeded, false);
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM clubs')).n, 6);
});
