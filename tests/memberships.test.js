'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, thrown } = require('./helpers');

const rows = (db, clubId) => db.all('SELECT * FROM club_memberships WHERE club_id = ?', [clubId]);

async function withClub(capacity = 2) {
  const ctx = await setup();
  const created = await ctx.s.clubs.createClub(ctx.alice.id, { name: 'Test club', capacity });
  return { ...ctx, club: created };
}

test('AC-10 joining a club with a free place creates exactly one membership row', async () => {
  const { db, s, bob, club } = await withClub();
  await s.memberships.join(bob.id, club.id);
  assert.equal((await rows(db, club.id)).length, 1);
  assert.deepEqual((await s.memberships.myClubs(bob.id)).map((c) => c.id), [club.id]);
});

test('AC-10 joining a club that does not exist returns 404', async () => {
  const { s, bob } = await withClub();
  assert.equal((await thrown(() => s.memberships.join(bob.id, 999))).status, 404);
});

test('AC-11 joining a full club returns 409 and creates no membership row', async () => {
  const { db, s, bob, carol, club } = await withClub(1);
  await s.memberships.join(bob.id, club.id);
  assert.equal((await thrown(() => s.memberships.join(carol.id, club.id))).status, 409);
  assert.equal((await rows(db, club.id)).length, 1);
});

test('AC-12 joining a club the user already belongs to returns 409 and only one row remains', async () => {
  const { db, s, bob, club } = await withClub();
  await s.memberships.join(bob.id, club.id);
  assert.equal((await thrown(() => s.memberships.join(bob.id, club.id))).status, 409);
  assert.equal((await rows(db, club.id)).length, 1);
});

test('AC-13 two simultaneous joins for the last place give one success and one 409', async () => {
  const { db, s, bob, carol, club } = await withClub(1);
  const results = await Promise.allSettled([
    s.memberships.join(bob.id, club.id),
    s.memberships.join(carol.id, club.id),
  ]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  const failed = results.find((r) => r.status === 'rejected');
  assert.equal(failed.reason.status, 409);
  assert.equal((await rows(db, club.id)).length, 1);
});

test('AC-14 a user leaves a club they belong to and the row is deleted', async () => {
  const { db, s, bob, club } = await withClub();
  await s.memberships.join(bob.id, club.id);
  await s.memberships.leave(bob.id, club.id);
  assert.equal((await rows(db, club.id)).length, 0);
});

test('AC-14 leaving a club they do not belong to returns 404', async () => {
  const { s, bob, club } = await withClub();
  assert.equal((await thrown(() => s.memberships.leave(bob.id, club.id))).status, 404);
});

test('AC-15 a user cannot remove another user\'s membership: 403 and the row remains', async () => {
  const { db, s, alice, bob, club } = await withClub();
  await s.memberships.join(bob.id, club.id);
  assert.equal((await thrown(() => s.memberships.leave(bob.id, club.id, alice.id))).status, 403);
  assert.equal((await thrown(() => s.memberships.leave(alice.id, club.id, bob.id))).status, 403);
  assert.equal((await rows(db, club.id)).length, 1);
});
