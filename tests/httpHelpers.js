'use strict';

const { openDb } = require('../src/data/db');
const { createServices } = require('../src/services');
const { createApp } = require('../src/app');
const { fakeHasher, NOW } = require('./helpers');

const silent = { info() {}, error() {} };

async function start(overrides = {}, google = null, modelClient = null) {
  const services = { ...createServices({ db: await openDb(), hasher: fakeHasher, modelClient, logger: silent, now: () => NOW }), ...overrides };
  const app = createApp({ services, sessionSecret: 'test-secret', google, logger: silent });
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

  remember(res) {
    const setCookies = res.headers.getSetCookie();
    if (setCookies.length) this.cookie = setCookies.map((c) => c.split(';')[0]).join('; ');
    return setCookies;
  }

  async call(method, path, body, rawBody) {
    const res = await fetch(this.base + path, {
      method,
      headers: { 'content-type': 'application/json', cookie: this.cookie },
      body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const setCookie = this.remember(res);
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, setCookie };
  }

  // A request that does not follow redirects, so a test can read where the server sends the browser.
  async raw(path) {
    const res = await fetch(this.base + path, { redirect: 'manual', headers: { cookie: this.cookie } });
    this.remember(res);
    const text = await res.text();
    const isJson = (res.headers.get('content-type') || '').includes('json');
    return { status: res.status, location: res.headers.get('location'), body: isJson && text ? JSON.parse(text) : null };
  }

  signUp(name) {
    return this.call('POST', '/api/auth/register', { email: `${name}@example.com`, password: 'password-1', displayName: name });
  }
}

async function withServer(fn, overrides, google, modelClient) {
  const { base, close } = await start(overrides, google, modelClient);
  try {
    await fn(base);
  } finally {
    await close();
  }
}

module.exports = { start, Client, withServer };
