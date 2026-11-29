'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb, migrate, inTransaction } = require('../src/data/db');
const { createServices } = require('../src/services');
const { fakeHasher } = require('./helpers');

test('AC-37 migrations are recorded and running them again changes nothing', () => {
  const db = openDb();
  const before = db.prepare('SELECT name FROM schema_migrations').all();
  assert.deepEqual(before.map((r) => r.name), ['001_initial.sql', '002_session_tokens.sql']);
  migrate(db);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get().n, 2);
});

test('AC-37 a failed transaction rolls back every change in it', () => {
  const db = openDb();
  db.prepare("INSERT INTO users (email, display_name) VALUES ('a@example.com', 'A')").run();
  assert.throws(() =>
    inTransaction(db, () => {
      db.prepare("INSERT INTO users (email, display_name) VALUES ('b@example.com', 'B')").run();
      throw new Error('boom');
    }), /boom/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
});

test('AC-37 the services use the real clock when none is injected', async () => {
  const s = createServices({ db: openDb(), hasher: fakeHasher });
  const host = await s.auth.register({ email: 'h@example.com', password: 'password-1' });
  const club = s.clubs.createClub(host.id, { name: 'Clock club', capacity: 2 });
  const soon = new Date(Date.now() + 3_600_000).toISOString();
  s.meetings.createMeeting(host.id, club.id, { startsAt: soon, placeOrLink: 'Online', topic: 'Real clock' });
  s.memberships.join(host.id, club.id);
  assert.equal(s.meetings.listUpcomingForUser(host.id).length, 1);
});
