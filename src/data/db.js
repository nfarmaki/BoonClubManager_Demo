'use strict';

// One small, asynchronous database interface with two drivers behind it:
//   SQLite  (node:sqlite) for local development and the tests,
//   PostgreSQL (pg)       for the public deployment.
// Services and repositories only ever see this interface, so they do not know which one is running.
//
//   db.get(sql, params)   -> the first row, or undefined
//   db.all(sql, params)   -> every row
//   db.run(sql, params)   -> { changes }
//   db.exec(sql)          -> run statements without parameters (migrations)
//   db.transaction(fn)    -> runs fn(tx) in one transaction; tx has get/all/run/exec too.
//                            Inside fn, use tx and not db.
//   db.dialect            -> 'sqlite' or 'postgres'
//   SQL is written with ? placeholders for both; the Postgres driver numbers them.

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createPgDriver } = require('./pgDriver');

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'migrations');

function createSqliteDriver(file) {
  const raw = new DatabaseSync(file);
  raw.exec('PRAGMA foreign_keys = ON');

  const statements = {
    dialect: 'sqlite',
    get: async (sql, params = []) => raw.prepare(sql).get(...params),
    all: async (sql, params = []) => raw.prepare(sql).all(...params),
    run: async (sql, params = []) => ({ changes: Number(raw.prepare(sql).run(...params).changes) }),
    exec: async (sql) => raw.exec(sql),
  };

  // There is one connection. Work is done one piece at a time, so another request's statement can
  // never land inside a transaction, and a rollback can never undo someone else's write.
  let tail = Promise.resolve();
  const exclusive = (fn) => {
    const result = tail.then(fn);
    tail = result.then(() => undefined, () => undefined);
    return result;
  };

  return {
    dialect: 'sqlite',
    get: (sql, params) => exclusive(() => statements.get(sql, params)),
    all: (sql, params) => exclusive(() => statements.all(sql, params)),
    run: (sql, params) => exclusive(() => statements.run(sql, params)),
    exec: (sql) => exclusive(() => statements.exec(sql)),
    // BEGIN IMMEDIATE takes the write lock up front, so a check and the write after it cannot interleave.
    transaction: (fn) =>
      exclusive(async () => {
        raw.exec('BEGIN IMMEDIATE');
        try {
          const result = await fn(statements);
          raw.exec('COMMIT');
          return result;
        } catch (error) {
          raw.exec('ROLLBACK');
          throw error;
        }
      }),
    close: async () => raw.close(),
  };
}

// Applies every numbered migration of the driver's dialect that has not run yet, in order.
// Applied files are never run again, and each one runs in its own transaction.
async function migrate(db) {
  await db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)');
  const applied = new Set((await db.all('SELECT name FROM schema_migrations')).map((r) => r.name));
  const dir = path.join(MIGRATIONS_DIR, db.dialect);
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.run('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
    });
  }
}

// A SQLite file (or ':memory:') by default; a PostgreSQL pool when one is given.
async function openDb(fileOrPool = ':memory:') {
  const db = typeof fileOrPool === 'string' ? createSqliteDriver(fileOrPool) : createPgDriver(fileOrPool);
  await migrate(db);
  return db;
}

module.exports = { openDb, migrate };
