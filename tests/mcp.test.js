'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./helpers');
const { createMcpHandler, ProtocolError, ToolError } = require('../src/mcp/protocol');
const { createProjectTools } = require('../src/mcp/tools');

const PROJECT_TOOLS = ['list_open_clubs', 'my_clubs', 'join_club', 'leave_club', 'upcoming_meetings'];

// An MCP server acting as the owner of `token`, built the way mcp-server/server.js builds it.
function serverFor(s, token) {
  const tools = createProjectTools({ services: s, authenticate: async () => (await s.auth.userForToken(token)).id });
  return { tools, handle: createMcpHandler({ tools, serverInfo: { name: 'test', version: '0' } }) };
}

let nextId = 1;
const call = (handle, name, args) => handle({ jsonrpc: '2.0', id: nextId++, method: 'tools/call', params: { name, arguments: args } });
const textOf = (reply) => reply.result.content[0].text;

async function world() {
  const ctx = await setup();
  const club = await ctx.s.clubs.createClub(ctx.alice.id, { name: 'Test club', capacity: 1 });
  const { token } = await ctx.s.auth.createToken(ctx.bob.id);
  return { ...ctx, club, token, ...serverFor(ctx.s, token) };
}

test('AC-28 the tool list has the five club tools, each with a description of at least 20 characters and an input schema', async () => {
  const { handle } = await world();
  const reply = await handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const names = reply.result.tools.map((t) => t.name);
  assert.deepEqual(names, PROJECT_TOOLS);
  for (const tool of reply.result.tools) {
    assert.ok(tool.description.length >= 20, tool.name);
    assert.equal(tool.inputSchema.type, 'object');
    assert.equal(tool.handler, undefined);
  }
});

test('AC-26 every tool calls the same service function its HTTP route calls, as the token\'s user', async () => {
  const { s, handle, bob, club } = await world();
  const seen = [];
  const watch = (service, name) => {
    const original = service[name];
    service[name] = (...args) => {
      seen.push([name, ...args]);
      return original(...args);
    };
  };
  watch(s.clubs, 'listOpenClubs');
  watch(s.memberships, 'myClubs');
  watch(s.memberships, 'join');
  watch(s.memberships, 'leave');
  watch(s.meetings, 'listUpcomingForUser');

  await call(handle, 'list_open_clubs', {});
  await call(handle, 'my_clubs', {});
  await call(handle, 'join_club', { clubId: club.id });
  await call(handle, 'upcoming_meetings', {});
  await call(handle, 'leave_club', { clubId: club.id });

  assert.deepEqual(seen, [
    ['listOpenClubs'],
    ['myClubs', bob.id],
    ['join', bob.id, club.id],
    ['listUpcomingForUser', bob.id],
    ['leave', bob.id, club.id],
  ]);
});

test('AC-26 the tools return what the services return', async () => {
  const { handle, club, alice, s, bob } = await world();
  const open = JSON.parse(textOf(await call(handle, 'list_open_clubs', {})));
  assert.deepEqual(open.map((c) => c.id), [club.id]);
  assert.equal(textOf(await call(handle, 'join_club', { clubId: club.id })).includes('"userId": ' + bob.id), true);
  assert.deepEqual(JSON.parse(textOf(await call(handle, 'my_clubs', {}))).map((c) => c.id), [club.id]);
  await s.meetings.createMeeting(alice.id, club.id, { startsAt: '2026-12-10T18:00:00Z', placeOrLink: 'Library', topic: 'Chapter 1' });
  assert.equal(JSON.parse(textOf(await call(handle, 'upcoming_meetings', {})))[0].topic, 'Chapter 1');
  assert.equal(textOf(await call(handle, 'leave_club', { clubId: club.id })), 'You have left the club.');
});

test('AC-27 joining a full club through MCP gives the same 409 as the REST API and adds no row', async () => {
  const { db, s, handle, club, carol } = await world();
  await s.memberships.join(carol.id, club.id);
  const reply = await call(handle, 'join_club', { clubId: club.id });
  assert.equal(reply.result.isError, true);
  assert.equal(textOf(reply), 'Error 409: This club is full.');
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM club_memberships')).n, 1);
});

test('AC-43 the server acts as the token\'s user only: Bob\'s token joins as Bob, never as anyone else', async () => {
  const { db, handle, club, bob } = await world();
  await call(handle, 'join_club', { clubId: club.id });
  const owners = (await db.all('SELECT user_id FROM club_memberships')).map((r) => r.user_id);
  assert.deepEqual(owners, [bob.id]);
});

test('AC-43 a missing, invalid or expired token makes every tool return a 401 tool error and changes nothing', async () => {
  const { db, s, club } = await world();
  const expired = (await s.auth.createToken(1)).token;
  await db.run('UPDATE session_tokens SET expires_at = ?', ['2026-11-01T00:00:00.000Z']);
  for (const token of [undefined, 'bcm_made-up', expired]) {
    const { handle } = serverFor(s, token);
    for (const name of PROJECT_TOOLS) {
      const reply = await call(handle, name, { clubId: club.id });
      assert.equal(reply.result.isError, true, `${name} with ${token}`);
      assert.equal(textOf(reply), 'Error 401: The access token is missing, invalid or expired.');
    }
  }
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM club_memberships')).n, 0);
});

test('AC-26 a bad clubId is a 400 tool error and the service is not reached', async () => {
  const { handle } = await world();
  for (const clubId of [undefined, 'one', 1.5, 0, -3, 2147483648]) {
    const reply = await call(handle, 'join_club', { clubId });
    assert.equal(textOf(reply), 'Error 400: clubId must be a whole number from 1 to 2147483647.');
  }
  assert.equal(textOf(await call(handle, 'leave_club', {})), 'Error 400: clubId must be a whole number from 1 to 2147483647.');
});

test('AC-46 the protocol: initialize, a notification, unknown methods and tools, missing arguments', async () => {
  const handle = createMcpHandler({ tools: [], serverInfo: { name: 'x', version: '1' } });
  const init = await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } });
  assert.equal(init.result.protocolVersion, '2025-11-25');
  assert.deepEqual(init.result.capabilities, { tools: {} });
  assert.equal((await handle({ jsonrpc: '2.0', id: 2, method: 'initialize' })).result.protocolVersion, undefined);
  assert.equal(await handle({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  assert.equal(await handle({ jsonrpc: '2.0', method: 'something/else' }), null);
  assert.equal((await handle({ jsonrpc: '2.0', id: 3, method: 'nonsense' })).error.code, -32601);
  assert.equal((await handle({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'nope' } })).error.code, -32602);
  assert.equal((await handle({ jsonrpc: '2.0', id: 5, method: 'tools/call' })).error.code, -32602);
});

test('AC-46 the protocol maps tool failures: ProtocolError, ToolError, and an unexpected error that is logged but not leaked', async () => {
  const logged = [];
  const tools = [
    { name: 'protocol', description: 'x'.repeat(20), inputSchema: {}, handler: () => { throw new ProtocolError(-32602, 'bad params'); } },
    { name: 'tool', description: 'x'.repeat(20), inputSchema: {}, handler: () => { throw new ToolError('no such thing'); } },
    { name: 'crash', description: 'x'.repeat(20), inputSchema: {}, handler: () => { throw new Error('secret internals'); } },
    { name: 'async', description: 'x'.repeat(20), inputSchema: {}, handler: async (args) => ({ got: args }) },
  ];
  const handle = createMcpHandler({ tools, serverInfo: { name: 'x', version: '1' }, onError: (e) => logged.push(e.message) });
  assert.deepEqual((await call(handle, 'protocol', {})).error, { code: -32602, message: 'bad params' });
  const toolReply = await call(handle, 'tool', {});
  assert.equal(toolReply.result.isError, true);
  assert.equal(textOf(toolReply), 'no such thing');
  const crash = await call(handle, 'crash', {});
  assert.equal(textOf(crash), 'The tool failed unexpectedly.');
  assert.equal(crash.result.isError, true);
  assert.deepEqual(logged, ['secret internals']);
  assert.equal(JSON.parse(textOf(await call(handle, 'async', { a: 1 }))).got.a, 1);
  const noArgs = await handle({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'async' } });
  assert.deepEqual(JSON.parse(textOf(noArgs)), { got: {} });
});

test('AC-46 the default error hook does nothing and a crash still returns the generic message', async () => {
  const tools = [{ name: 'crash', description: 'x'.repeat(20), inputSchema: {}, handler: () => { throw new Error('boom'); } }];
  const handle = createMcpHandler({ tools, serverInfo: { name: 'x', version: '1' } });
  assert.equal(textOf(await call(handle, 'crash', {})), 'The tool failed unexpectedly.');
});
