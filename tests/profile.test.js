'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./helpers');
const repos = require('../src/data/repos');
const { publicUser } = require('../src/services/publicUser');
const { AVATAR_ICONS, AVATAR_COLORS } = require('../src/constants');

test('AC-78 migration 004 adds empty avatar columns, so every existing user starts with no avatar', async () => {
  const { db, alice } = await setup();
  const columns = (await db.all('PRAGMA table_info(users)')).map((c) => c.name);
  assert.ok(columns.includes('avatar_icon'));
  assert.ok(columns.includes('avatar_color'));
  const row = await db.get('SELECT avatar_icon, avatar_color FROM users WHERE id = ?', [alice.id]);
  assert.equal(row.avatar_icon, null);
  assert.equal(row.avatar_color, null);
});

test('AC-72 a new account has no avatar and has a password; a Google-only account has no password', async () => {
  const { s, alice } = await setup();
  assert.equal(alice.avatar, null);
  assert.equal(alice.hasPassword, true);
  const viaGoogle = await s.auth.signInWithProvider({ provider: 'google', subject: 'g-new', email: 'new@example.com', emailVerified: true });
  assert.equal(viaGoogle.hasPassword, false);
  assert.equal(viaGoogle.avatar, null);
});

test('AC-73 the public user shows an avatar only when both stored keys are on the lists', async () => {
  const row = { id: 1, email: 'a@example.com', display_name: 'A', password_hash: 'x' };
  assert.deepEqual(publicUser({ ...row, avatar_icon: 'quill', avatar_color: 'plum' }).avatar, { icon: 'quill', color: 'plum' });
  assert.equal(publicUser({ ...row, avatar_icon: 'quill', avatar_color: null }).avatar, null);
  assert.equal(publicUser({ ...row, avatar_icon: 'bogus', avatar_color: 'plum' }).avatar, null);
  assert.equal(publicUser({ ...row, avatar_icon: 'quill', avatar_color: 'pink' }).avatar, null);
});

test('AC-73 the avatar lists hold 16 icons and 6 colours, each key once', () => {
  assert.equal(AVATAR_ICONS.length, 16);
  assert.equal(AVATAR_COLORS.length, 6);
  assert.equal(new Set(AVATAR_ICONS).size, 16);
  assert.equal(new Set(AVATAR_COLORS).size, 6);
  assert.throws(() => AVATAR_ICONS.push('x'), TypeError);
});

test('AC-73 the data layer writes only the profile fields it is given, and sets a password hash', async () => {
  const { db, alice } = await setup();
  await repos.users.updateProfile(db, alice.id, { avatarIcon: 'quill', avatarColor: 'plum' });
  let row = await db.get('SELECT * FROM users WHERE id = ?', [alice.id]);
  assert.equal(row.avatar_icon, 'quill');
  assert.equal(row.display_name, 'Alice');
  await repos.users.updateProfile(db, alice.id, { displayName: 'Alicia', avatarIcon: null, avatarColor: null });
  row = await db.get('SELECT * FROM users WHERE id = ?', [alice.id]);
  assert.equal(row.display_name, 'Alicia');
  assert.equal(row.avatar_icon, null);
  await repos.users.updateProfile(db, alice.id, {});
  await repos.users.setPasswordHash(db, alice.id, 'hashed:new');
  assert.equal((await db.get('SELECT password_hash FROM users WHERE id = ?', [alice.id])).password_hash, 'hashed:new');
});

test('AC-75 the data layer lists how an account can sign in', async () => {
  const { s, db, alice } = await setup();
  assert.deepEqual(await repos.users.identityProviders(db, alice.id), []);
  const viaGoogle = await s.auth.signInWithProvider({ provider: 'google', subject: 'g-alice', email: 'alice@example.com', emailVerified: true });
  assert.equal(viaGoogle.id, alice.id);
  assert.deepEqual(await repos.users.identityProviders(db, alice.id), ['google']);
});
