'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, thrown } = require('./helpers');

const meeting = (over = {}) => ({ startsAt: '2026-12-10T18:00:00Z', placeOrLink: 'Library room 2', topic: 'Chapters 1-3', ...over });

async function withClub() {
  const ctx = await setup();
  const club = ctx.s.clubs.createClub(ctx.alice.id, { name: 'Test club', capacity: 5 });
  return { ...ctx, club };
}

test('AC-16 the host schedules, edits and deletes a meeting', async () => {
  const { s, alice, club } = await withClub();
  const created = s.meetings.createMeeting(alice.id, club.id, meeting({ questions: [' Who is right? '], tags: ['themes', 'themes'] }));
  assert.deepEqual(created.questions, ['Who is right?']);
  assert.deepEqual(created.tags, ['themes']);
  const updated = s.meetings.updateMeeting(alice.id, created.id, meeting({ topic: 'Chapters 4-6' }));
  assert.equal(updated.topic, 'Chapters 4-6');
  s.meetings.deleteMeeting(alice.id, created.id);
  assert.equal(thrown(() => s.meetings.deleteMeeting(alice.id, created.id)).status, 404);
});

test('AC-16 a non-host gets 403 and nothing changes', async () => {
  const { db, s, alice, bob, club } = await withClub();
  assert.equal(thrown(() => s.meetings.createMeeting(bob.id, club.id, meeting())).status, 403);
  const created = s.meetings.createMeeting(alice.id, club.id, meeting());
  assert.equal(thrown(() => s.meetings.updateMeeting(bob.id, created.id, meeting({ topic: 'Hijacked' }))).status, 403);
  assert.equal(thrown(() => s.meetings.deleteMeeting(bob.id, created.id)).status, 403);
  assert.equal(db.prepare('SELECT topic FROM meetings WHERE id = ?').get(created.id).topic, 'Chapters 1-3');
  assert.equal(thrown(() => s.meetings.createMeeting(alice.id, 999, meeting())).status, 404);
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
    assert.equal(thrown(() => s.meetings.createMeeting(alice.id, club.id, meeting(over))).status, 400, JSON.stringify(over));
  }
});

test('AC-17 a member sees only future meetings from joined clubs, soonest first', async () => {
  const { db, s, alice, bob, club } = await withClub();
  const other = s.clubs.createClub(alice.id, { name: 'Not joined', capacity: 5 });
  s.memberships.join(bob.id, club.id);
  s.meetings.createMeeting(alice.id, club.id, meeting({ startsAt: '2026-12-20T18:00:00Z', topic: 'Later' }));
  s.meetings.createMeeting(alice.id, club.id, meeting({ startsAt: '2026-12-05T18:00:00Z', topic: 'Sooner' }));
  s.meetings.createMeeting(alice.id, other.id, meeting({ topic: 'Other club' }));
  // A meeting that has already happened is inserted directly: the service refuses to create one.
  db.prepare("INSERT INTO meetings (club_id, starts_at, place_or_link, topic) VALUES (?, '2026-11-01T18:00:00.000Z', 'x', 'Past')").run(club.id);
  assert.deepEqual(s.meetings.listUpcomingForUser(bob.id).map((m) => m.topic), ['Sooner', 'Later']);
  assert.deepEqual(s.meetings.listUpcomingForUser(alice.id), []);
});

test('AC-18 scheduling a meeting that starts in the past returns 400', async () => {
  const { s, alice, club } = await withClub();
  assert.equal(thrown(() => s.meetings.createMeeting(alice.id, club.id, meeting({ startsAt: '2026-11-30T10:00:00Z' }))).status, 400);
  assert.equal(thrown(() => s.meetings.createMeeting(alice.id, club.id, meeting({ startsAt: '2026-12-01T10:00:00Z' }))).status, 400);
});

test('AC-48 a club\'s meetings are visible to its host and members only, soonest first', async () => {
  const { s, alice, bob, carol, club } = await withClub();
  s.memberships.join(bob.id, club.id);
  s.meetings.createMeeting(alice.id, club.id, meeting({ startsAt: '2026-12-20T18:00:00Z', topic: 'Later', questions: ['Why?'], tags: ['plot'] }));
  s.meetings.createMeeting(alice.id, club.id, meeting({ startsAt: '2026-12-05T18:00:00Z', topic: 'Sooner' }));
  for (const who of [alice, bob]) {
    assert.deepEqual(s.meetings.listForClub(who.id, club.id).map((m) => m.topic), ['Sooner', 'Later']);
  }
  assert.deepEqual(s.meetings.listForClub(alice.id, club.id)[1].questions, ['Why?']);
  assert.equal(thrown(() => s.meetings.listForClub(carol.id, club.id)).status, 403);
  assert.equal(thrown(() => s.meetings.listForClub(alice.id, 999)).status, 404);
});
