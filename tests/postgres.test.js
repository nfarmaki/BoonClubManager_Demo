'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createPgDriver, numberPlaceholders } = require('../src/data/pgDriver');
const { connect } = require('../src/data/connect');
const { openDb } = require('../src/data/db');

// A pool that records what it is asked and answers from a script; no database is involved.
function fakePool({ failOn } = {}) {
  const log = [];
  const client = {
    query: async (sql, params) => {
      log.push({ sql, params });
      if (failOn && sql.includes(failOn)) throw new Error('boom');
      return { rows: [{ n: 1 }, { n: 2 }], rowCount: 2 };
    },
    release: () => log.push({ released: true }),
  };
  return { log, query: client.query, connect: async () => client, end: async () => log.push({ ended: true }) };
}

test('AC-62 question-mark placeholders become numbered $n placeholders in order', () => {
  assert.equal(numberPlaceholders('SELECT * FROM t WHERE a = ? AND b = ?'), 'SELECT * FROM t WHERE a = $1 AND b = $2');
  assert.equal(numberPlaceholders('SELECT 1'), 'SELECT 1');
});

test('AC-62 the PostgreSQL driver answers get, all, run and exec through the pool', async () => {
  const pool = fakePool();
  const db = createPgDriver(pool);
  assert.equal(db.dialect, 'postgres');
  assert.deepEqual(await db.get('SELECT n FROM t WHERE id = ?', [7]), { n: 1 });
  assert.equal((await db.all('SELECT n FROM t')).length, 2);
  assert.deepEqual(await db.run('DELETE FROM t WHERE id = ?', [7]), { changes: 2 });
  await db.exec('CREATE TABLE x (id INT)');
  assert.deepEqual(pool.log[0], { sql: 'SELECT n FROM t WHERE id = $1', params: [7] });
  await db.close();
  assert.ok(pool.log.some((entry) => entry.ended));
});

test('AC-62 a transaction uses one borrowed connection, commits, and gives it back', async () => {
  const pool = fakePool();
  const db = createPgDriver(pool);
  const result = await db.transaction(async (tx) => {
    await tx.run('INSERT INTO t (a) VALUES (?)', [1]);
    return 'done';
  });
  assert.equal(result, 'done');
  assert.deepEqual(pool.log.map((e) => e.sql ?? 'released'), ['BEGIN', 'INSERT INTO t (a) VALUES ($1)', 'COMMIT', 'released']);
});

test('AC-62 a failing transaction rolls back, still gives the connection back, and rethrows', async () => {
  const pool = fakePool({ failOn: 'INSERT' });
  const db = createPgDriver(pool);
  await assert.rejects(db.transaction((tx) => tx.run('INSERT INTO t (a) VALUES (?)', [1])), /boom/);
  assert.deepEqual(pool.log.map((e) => e.sql ?? 'released'), ['BEGIN', 'INSERT INTO t (a) VALUES ($1)', 'ROLLBACK', 'released']);
});

test('AC-62 connect picks PostgreSQL when DATABASE_URL is set and a SQLite file otherwise', async () => {
  const seen = [];
  const pool = fakePool();
  // The pool would normally run the migrations; this one just accepts them.
  const pg = await connect({ DATABASE_URL: 'postgres://example/db' }, { createPool: (url) => { seen.push(url); return pool; } });
  assert.deepEqual(seen, ['postgres://example/db']);
  assert.equal(pg.dialect, 'postgres');
  assert.ok(pool.log.some((entry) => String(entry.sql).includes('schema_migrations')));

  const os = require('node:os');
  const path = require('node:path');
  const file = path.join(os.tmpdir(), `bookclub-connect-${process.pid}`, 'nested', 'a.db');
  const sqlite = await connect({ DATABASE_FILE: file });
  assert.equal(sqlite.dialect, 'sqlite');
  assert.equal((await sqlite.get('SELECT COUNT(*) AS n FROM users')).n, 0);
  await sqlite.close();
  assert.equal(typeof openDb, 'function');
});
