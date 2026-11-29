'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, thrown } = require('./helpers');

const club = (over = {}) => ({ name: 'Sci-fi Sundays', description: 'Weekly sci-fi.', capacity: 3, ...over });

test('AC-6 a user creates a club and becomes its host', async () => {
  const { s, alice } = await setup();
  const created = s.clubs.createClub(alice.id, club());
  assert.equal(created.host_id, alice.id);
  assert.equal(created.capacity, 3);
});

test('AC-6 capacity 0, a fraction, a non-number, an empty name and an unknown book are rejected with 400', async () => {
  const { s, alice } = await setup();
  for (const bad of [{ capacity: 0 }, { capacity: 2.5 }, { capacity: '3' }, { name: '  ' }, { currentBookId: 999 }]) {
    assert.equal(thrown(() => s.clubs.createClub(alice.id, club(bad))).status, 400, JSON.stringify(bad));
  }
});

test('AC-6 a club can have a current book and an empty description', async () => {
  const { s, alice } = await setup();
  const book = s.clubs.createBook(alice.id, { title: 'Dune', author: 'Frank Herbert' });
  const created = s.clubs.createClub(alice.id, { name: 'Dune club', capacity: 5, currentBookId: book.id });
  assert.equal(created.current_book_id, book.id);
  assert.equal(created.description, '');
  assert.equal(thrown(() => s.clubs.createBook(alice.id, { title: '', author: 'x' })).status, 400);
});

test('AC-7 the host edits their club; another user gets 403 and the club is unchanged', async () => {
  const { s, alice, bob } = await setup();
  const created = s.clubs.createClub(alice.id, club());
  const updated = s.clubs.updateClub(alice.id, created.id, club({ name: 'Renamed', capacity: 4 }));
  assert.equal(updated.name, 'Renamed');
  assert.equal(thrown(() => s.clubs.updateClub(bob.id, created.id, club({ name: 'Hijacked' }))).status, 403);
  assert.equal(s.clubs.getClub(created.id).name, 'Renamed');
  assert.equal(thrown(() => s.clubs.updateClub(alice.id, 999, club())).status, 404);
});

test('AC-8 the host deletes their club; another user gets 403 and the club still exists', async () => {
  const { s, alice, bob } = await setup();
  const created = s.clubs.createClub(alice.id, club());
  assert.equal(thrown(() => s.clubs.deleteClub(bob.id, created.id)).status, 403);
  assert.ok(s.clubs.getClub(created.id));
  s.clubs.deleteClub(alice.id, created.id);
  assert.equal(thrown(() => s.clubs.getClub(created.id)).status, 404);
});

test('AC-8 deleting a club also removes its memberships and meetings', async () => {
  const { db, s, alice, bob } = await setup();
  const created = s.clubs.createClub(alice.id, club());
  s.memberships.join(bob.id, created.id);
  s.meetings.createMeeting(alice.id, created.id, { startsAt: '2026-12-10T18:00:00Z', placeOrLink: 'Library', topic: 'Chapter 1' });
  s.clubs.deleteClub(alice.id, created.id);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM club_memberships').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM meetings').get().n, 0);
});

test('AC-9 the open-clubs list excludes full clubs and shows free places', async () => {
  const { s, alice, bob } = await setup();
  const open = s.clubs.createClub(alice.id, club({ name: 'Open', capacity: 2 }));
  const full = s.clubs.createClub(alice.id, club({ name: 'Full', capacity: 1 }));
  s.memberships.join(bob.id, full.id);
  s.memberships.join(bob.id, open.id);
  const list = s.clubs.listOpenClubs();
  assert.deepEqual(list.map((c) => c.name), ['Open']);
  assert.equal(list[0].free_places, 1);
});

test('AC-36 lowering capacity below the current member count is refused with 409', async () => {
  const { s, alice, bob, carol } = await setup();
  const created = s.clubs.createClub(alice.id, club({ capacity: 3 }));
  s.memberships.join(bob.id, created.id);
  s.memberships.join(carol.id, created.id);
  assert.equal(thrown(() => s.clubs.updateClub(alice.id, created.id, club({ capacity: 1 }))).status, 409);
  assert.equal(s.clubs.getClub(created.id).capacity, 3);
  assert.equal(s.clubs.updateClub(alice.id, created.id, club({ capacity: 2 })).capacity, 2);
});

test('AC-9 a club read carries its current book and its member count', async () => {
  const { s, alice, bob } = await setup();
  const book = s.clubs.createBook(alice.id, { title: 'Dune', author: 'Frank Herbert' });
  const created = s.clubs.createClub(alice.id, club({ currentBookId: book.id, capacity: 4 }));
  s.memberships.join(bob.id, created.id);
  const read = s.clubs.getClub(created.id);
  assert.equal(read.book_title, 'Dune');
  assert.equal(read.book_author, 'Frank Herbert');
  assert.equal(read.member_count, 1);
  const open = s.clubs.listOpenClubs()[0];
  assert.equal(open.book_title, 'Dune');
  assert.equal(s.memberships.myClubs(bob.id)[0].book_title, 'Dune');
  assert.equal(s.memberships.myClubs(bob.id)[0].member_count, 1);
});

test('AC-48 a host sees every club they run, full ones included, and nobody else\'s', async () => {
  const { s, alice, bob } = await setup();
  const full = s.clubs.createClub(alice.id, club({ name: 'Full', capacity: 1 }));
  s.clubs.createClub(alice.id, club({ name: 'Roomy', capacity: 5 }));
  s.clubs.createClub(bob.id, club({ name: 'Bob\'s' }));
  s.memberships.join(bob.id, full.id);
  const hosted = s.clubs.listHostedClubs(alice.id);
  assert.deepEqual(hosted.map((c) => c.name), ['Full', 'Roomy']);
  assert.deepEqual(hosted.map((c) => c.free_places), [0, 5]);
  assert.deepEqual(s.clubs.listHostedClubs(bob.id).map((c) => c.name), ['Bob\'s']);
});

test('AC-56 every club carries its host\'s display name', async () => {
  const { s, alice } = await setup();
  const club = s.clubs.createClub(alice.id, { name: 'Named', capacity: 3 });
  assert.equal(s.clubs.getClub(club.id).host_name, 'Alice');
  assert.equal(s.clubs.listOpenClubs()[0].host_name, 'Alice');
});
