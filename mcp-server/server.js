'use strict';

// The project's MCP server. It speaks JSON-RPC over stdin/stdout, so nothing but protocol may be
// written to stdout: all logging goes to stderr.
//
// It acts as one user: the owner of the token in MCP_TOKEN. Create a token in the app
// (POST /api/me/tokens while signed in) and put it in the MCP_TOKEN environment variable.
// The token is checked on every tool call, so an expired or revoked token stops working at once.

const readline = require('node:readline');
const { createMcpHandler } = require('../src/mcp/protocol');
const { createProjectTools } = require('../src/mcp/tools');
const { connect } = require('../src/data/connect');
const { createServices } = require('../src/services');
const lectureTools = require('./lectures');

// The MCP server never registers or signs anyone in, so it gets a hasher that refuses to run.
const noPasswords = {
  hash: () => { throw new Error('The MCP server does not handle passwords.'); },
  verify: () => { throw new Error('The MCP server does not handle passwords.'); },
};
const toStderr = { info: (line) => console.error(line), error: (line) => console.error(line) };
// The database opens in the background; messages that arrive meanwhile wait for it (see `queue` below).
let services;
const ready = connect().then((db) => {
  services = createServices({ db, hasher: noPasswords, logger: toStderr });
});

const projectTools = createProjectTools({
  // Services are read at call time, after the database is ready.
  services: { get clubs() { return services.clubs; }, get memberships() { return services.memberships; }, get meetings() { return services.meetings; } },
  authenticate: async () => (await services.auth.userForToken(process.env.MCP_TOKEN)).id,
});

const handle = createMcpHandler({
  tools: [...lectureTools, ...projectTools],
  serverInfo: { name: 'book-club-manager', version: '0.2.0' },
  onError: (error) => console.error(`Tool error: ${error.message}`),
});

function send(reply) {
  process.stdout.write(`${JSON.stringify(reply)}\n`);
}

// Messages are answered one at a time, in the order they arrive.
let queue = ready;
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  queue = queue.then(async () => {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    }
    const reply = await handle(msg);
    if (reply) send(reply);
    return undefined;
  });
});
