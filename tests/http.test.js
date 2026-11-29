'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/data/db');
const { createServices } = require('../src/services');
const { createApp } = require('../src/app');
const { fakeHasher, NOW } = require('./helpers');

const silent = { error() {} };

async function start(overrides = {}) {
  const services = { ...createServices({ db: openDb(), hasher: fakeHasher, now: () => NOW }), ...overrides };
  const app = createApp({ services, sessionSecret: 'test-secret', logger: silent });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const close = () => new Promise((resolve) => server.close(resolve));
  return { base, close };
}

// A tiny browser: it keeps the session cookie between requests.
class Client {
  constructor(base) {
    this.base = base;
    this.cookie = '';
  }

  async call(method, path, body, rawBody) {
    const res = await fetch(this.base + path, {
      method,
      headers: { 'content-type': 'application/json', cookie: this.cookie },
      body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const setCookies = res.headers.getSetCookie();
    if (setCookies.length) this.cookie = setCookies.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, setCookie: setCookies };
  }

  signUp(name) {
    return this.call('POST', '/api/auth/register', { email: `${name}@example.com`, password: 'password-1', displayName: name });
  }
}

async function withServer(fn, overrides) {
  const { base, close } = await start(overrides);
  try {
    await fn(base);
  } finally {
    await close();
  }
}

test('AC-5 every protected route returns 401 with a readable message when nobody is signed in', () =>
  withServer(async (base) => {
    const anon = new Client(base);
    const routes = [
      ['GET', '/api/me'], ['GET', '/api/clubs'], ['POST', '/api/clubs'], ['GET', '/api/clubs/1'],
      ['PUT', '/api/clubs/1'], ['DELETE', '/api/clubs/1'], ['POST', '/api/books'],
      ['POST', '/api/clubs/1/members'], ['DELETE', '/api/clubs/1/members/1'],
      ['GET', '/api/me/clubs'], ['GET', '/api/me/meetings'],
      ['POST', '/api/clubs/1/meetings'], ['PUT', '/api/meetings/1'], ['DELETE', '/api/meetings/1'],
    ];
    for (const [method, path] of routes) {
      const res = await anon.call(method, path, method === 'GET' || method === 'DELETE' ? undefined : {});
      assert.equal(res.status, 401, `${method} ${path}`);
      assert.equal(res.body.error, 'Please sign in to continue.');
    }
  }));

test('AC-2 registering signs the user in; the session cookie is HttpOnly and SameSite', () =>
  withServer(async (base) => {
    const c = new Client(base);
    const res = await c.signUp('alice');
    assert.equal(res.status, 201);
    assert.equal(res.body.email, 'alice@example.com');
    assert.equal(res.body.password_hash, undefined);
    assert.match(res.setCookie[0], /HttpOnly/i);
    assert.match(res.setCookie[0], /SameSite=Lax/i);
    assert.equal((await c.call('GET', '/api/me')).body.displayName, 'alice');
  }));

test('AC-2 a wrong password returns 401 "Invalid email or password." and no session', () =>
  withServer(async (base) => {
    await new Client(base).signUp('alice');
    const c = new Client(base);
    const res = await c.call('POST', '/api/auth/login', { email: 'alice@example.com', password: 'wrong-password' });
    assert.equal(res.status, 401);
    assert.equal(res.body.error, 'Invalid email or password.');
    assert.equal((await c.call('GET', '/api/me')).status, 401);
  }));

test('AC-2 the right password signs in on a fresh session', () =>
  withServer(async (base) => {
    await new Client(base).signUp('alice');
    const c = new Client(base);
    const res = await c.call('POST', '/api/auth/login', { email: 'alice@example.com', password: 'password-1' });
    assert.equal(res.status, 200);
    assert.equal((await c.call('GET', '/api/me')).body.email, 'alice@example.com');
  }));

test('AC-39 signing out ends the session', () =>
  withServer(async (base) => {
    const c = new Client(base);
    await c.signUp('alice');
    const out = await c.call('POST', '/api/auth/logout');
    assert.equal(out.status, 204);
    assert.equal((await c.call('GET', '/api/me')).status, 401);
  }));

test('AC-6 creating a club over HTTP returns 201; capacity 0 returns 400 with a sentence', () =>
  withServer(async (base) => {
    const c = new Client(base);
    await c.signUp('alice');
    const ok = await c.call('POST', '/api/clubs', { name: 'Sci-fi Sundays', capacity: 3 });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.capacity, 3);
    const bad = await c.call('POST', '/api/clubs', { name: 'Broken', capacity: 0 });
    assert.equal(bad.status, 400);
    assert.match(bad.body.error, /Capacity must be/);
  }));

test('AC-7 and AC-8 only the host may edit or delete a club: 403 for anyone else', () =>
  withServer(async (base) => {
    const host = new Client(base);
    const other = new Client(base);
    await host.signUp('alice');
    await other.signUp('bob');
    const club = (await host.call('POST', '/api/clubs', { name: 'Mine', capacity: 2 })).body;
    assert.equal((await other.call('PUT', `/api/clubs/${club.id}`, { name: 'Stolen', capacity: 2 })).status, 403);
    assert.equal((await other.call('DELETE', `/api/clubs/${club.id}`)).status, 403);
    assert.equal((await host.call('PUT', `/api/clubs/${club.id}`, { name: 'Renamed', capacity: 2 })).body.name, 'Renamed');
    assert.equal((await host.call('DELETE', `/api/clubs/${club.id}`)).status, 204);
    assert.equal((await host.call('GET', `/api/clubs/${club.id}`)).status, 404);
  }));

test('AC-10 AC-11 AC-12 joining over HTTP: 201, then 409 for already joined, then 409 for full', () =>
  withServer(async (base) => {
    const host = new Client(base);
    const bob = new Client(base);
    const carol = new Client(base);
    await host.signUp('alice');
    await bob.signUp('bob');
    await carol.signUp('carol');
    const club = (await host.call('POST', '/api/clubs', { name: 'Tiny', capacity: 1 })).body;
    assert.equal((await bob.call('POST', `/api/clubs/${club.id}/members`)).status, 201);
    const twice = await bob.call('POST', `/api/clubs/${club.id}/members`);
    assert.equal(twice.status, 409);
    assert.equal(twice.body.error, 'You are already a member of this club.');
    const full = await carol.call('POST', `/api/clubs/${club.id}/members`);
    assert.equal(full.status, 409);
    assert.equal(full.body.error, 'This club is full.');
    assert.deepEqual((await bob.call('GET', '/api/me/clubs')).body.map((x) => x.id), [club.id]);
    assert.equal((await bob.call('GET', '/api/clubs')).body.length, 0);
  }));

test('AC-14 and AC-15 leaving: own membership 204, someone else\'s 403, not a member 404', () =>
  withServer(async (base) => {
    const host = new Client(base);
    const bob = new Client(base);
    await host.signUp('alice');
    const bobUser = (await bob.signUp('bob')).body;
    const club = (await host.call('POST', '/api/clubs', { name: 'Club', capacity: 3 })).body;
    await bob.call('POST', `/api/clubs/${club.id}/members`);
    const hostUser = (await host.call('GET', '/api/me')).body;
    assert.equal((await bob.call('DELETE', `/api/clubs/${club.id}/members/${hostUser.id}`)).status, 403);
    assert.equal((await host.call('DELETE', `/api/clubs/${club.id}/members/${bobUser.id}`)).status, 403);
    assert.equal((await bob.call('DELETE', `/api/clubs/${club.id}/members/${bobUser.id}`)).status, 204);
    assert.equal((await bob.call('DELETE', `/api/clubs/${club.id}/members/${bobUser.id}`)).status, 404);
  }));

test('AC-16 AC-17 AC-18 meetings over HTTP: host creates, member sees, past start is 400, non-host is 403', () =>
  withServer(async (base) => {
    const host = new Client(base);
    const bob = new Client(base);
    await host.signUp('alice');
    await bob.signUp('bob');
    const club = (await host.call('POST', '/api/clubs', { name: 'Club', capacity: 3 })).body;
    await bob.call('POST', `/api/clubs/${club.id}/members`);
    const meeting = { startsAt: '2026-12-10T18:00:00Z', placeOrLink: 'Library', topic: 'Chapter 1' };
    const made = await host.call('POST', `/api/clubs/${club.id}/meetings`, meeting);
    assert.equal(made.status, 201);
    assert.equal((await bob.call('POST', `/api/clubs/${club.id}/meetings`, meeting)).status, 403);
    assert.equal((await host.call('POST', `/api/clubs/${club.id}/meetings`, { ...meeting, startsAt: '2026-11-01T10:00:00Z' })).status, 400);
    assert.equal((await bob.call('GET', '/api/me/meetings')).body.length, 1);
    assert.equal((await host.call('PUT', `/api/meetings/${made.body.id}`, { ...meeting, topic: 'Chapter 2' })).body.topic, 'Chapter 2');
    assert.equal((await bob.call('DELETE', `/api/meetings/${made.body.id}`)).status, 403);
    assert.equal((await host.call('DELETE', `/api/meetings/${made.body.id}`)).status, 204);
  }));

test('AC-6 a book can be created over HTTP and used as a club\'s current book', () =>
  withServer(async (base) => {
    const c = new Client(base);
    await c.signUp('alice');
    const book = await c.call('POST', '/api/books', { title: 'Dune', author: 'Frank Herbert' });
    assert.equal(book.status, 201);
    const club = await c.call('POST', '/api/clubs', { name: 'Dune club', capacity: 4, currentBookId: book.body.id });
    assert.equal(club.body.current_book_id, book.body.id);
  }));

test('AC-38 bad input over HTTP gives readable JSON errors: bad id, bad JSON, empty body, unknown address', () =>
  withServer(async (base) => {
    const c = new Client(base);
    await c.signUp('alice');
    assert.equal((await c.call('GET', '/api/clubs/abc')).body.error, 'The id in the address is not valid.');
    assert.equal((await c.call('POST', '/api/clubs', undefined, '{not json')).body.error, 'The request body is not valid JSON.');
    assert.equal((await c.call('POST', '/api/clubs', undefined, undefined)).status, 400);
    const missing = await c.call('GET', '/api/nothing-here');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error, 'That address does not exist.');
  }));

test('AC-38 an unexpected server error returns 500 with a generic sentence and no stack trace', () =>
  withServer(
    async (base) => {
      const c = new Client(base);
      await c.signUp('alice');
      const res = await c.call('GET', '/api/clubs');
      assert.equal(res.status, 500);
      assert.equal(res.body.error, 'Something went wrong on our side. Please try again.');
      assert.equal(JSON.stringify(res.body).includes('secret database detail'), false);
    },
    { clubs: { listOpenClubs: () => { throw new Error('secret database detail'); } } },
  ));
