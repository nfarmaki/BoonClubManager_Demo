'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { openDb } = require('./db');

// pg is only loaded when a PostgreSQL address is given, so local work needs nothing but Node.
const defaultCreatePool = (connectionString) => {
  const { Pool } = require('pg');
  return new Pool({ connectionString, max: 5 });
};

// Chooses the database from the environment: DATABASE_URL means PostgreSQL (the public deployment),
// otherwise a SQLite file (DATABASE_FILE, or data/bookclub.db), which is what local development uses.
async function connect(env = process.env, { rootDir = path.join(__dirname, '..', '..'), createPool = defaultCreatePool } = {}) {
  if (env.DATABASE_URL) return openDb(createPool(env.DATABASE_URL));
  const file = env.DATABASE_FILE || path.join(rootDir, 'data', 'bookclub.db');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return openDb(file);
}

module.exports = { connect };
