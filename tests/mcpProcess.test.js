'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { openDb } = require('../src/data/db');
const { createServices } = require('../src/services');
const { fakeHasher } = require('./helpers');

const SERVER = path.join(__dirname, '..', 'mcp-server', 'server.js');

// Starts the real MCP server process on a database file, sends it messages, and returns its replies.
function talk(env, messages) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER], { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (chunk) => {
      out += chunk;
      const replies = out.split('\n').filter(Boolean).map((l) => JSON.parse(l));
      if (replies.length >= messages.filter((m) => m.id !== undefined).length) {
        child.kill();
        resolve(replies);
      }
    });
    child.on('error', reject);
    for (const message of messages) child.stdin.write(`${JSON.stringify(message)}\n`);
  });
}

test('AC-47 the real MCP server process answers as the user who owns MCP_TOKEN and as nobody else', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bookclub-mcp-'));
  const file = path.join(dir, 'test.db');
  const db = await openDb(file);
  const s = createServices({ db, hasher: fakeHasher, logger: { info() {}, error() {} } });
  const host = await s.auth.register({ email: 'host@example.com', password: 'password-1' });
  const bob = await s.auth.register({ email: 'bob@example.com', password: 'password-2' });
  const club = await s.clubs.createClub(host.id, { name: 'Process club', capacity: 3 });
  await s.memberships.join(bob.id, club.id);
  const { token } = await s.auth.createToken(bob.id);
  db.close();

  const ask = (id, name, args = {}) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });

  const withToken = await talk({ DATABASE_FILE: file, MCP_TOKEN: token }, [ask(1, 'my_clubs'), ask(2, 'find_lecture', { number: 1 })]);
  assert.equal(JSON.parse(withToken[0].result.content[0].text)[0].name, 'Process club');
  assert.equal(withToken[1].result.isError, false);

  const withoutToken = await talk({ DATABASE_FILE: file, MCP_TOKEN: '' }, [ask(1, 'my_clubs')]);
  assert.equal(withoutToken[0].result.isError, true);
  assert.match(withoutToken[0].result.content[0].text, /^Error 401/);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('AC-47 a line that is not JSON gets a parse error instead of crashing the server', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bookclub-mcp-'));
  const child = spawn(process.execPath, [SERVER], { env: { ...process.env, DATABASE_FILE: path.join(dir, 't.db') }, stdio: ['pipe', 'pipe', 'pipe'] });
  const reply = await new Promise((resolve) => {
    child.stdout.once('data', (chunk) => resolve(JSON.parse(String(chunk))));
    child.stdin.write('this is not json\n');
  });
  child.kill();
  assert.equal(reply.error.code, -32700);
  fs.rmSync(dir, { recursive: true, force: true });
});
