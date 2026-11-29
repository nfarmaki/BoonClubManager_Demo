'use strict';

// Adds demo data to the local database:   npm run seed
// It refuses to run in production, and it does nothing if the demo readers already exist.

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to add demo data in production.');
  process.exit(1);
}

const fs = require('node:fs');
const path = require('node:path');
const { openDb } = require('../src/data/db');
const { createServices } = require('../src/services');
const hasher = require('../src/infra/bcryptHasher');
const { seed } = require('../src/seed');

const dbFile = process.env.DATABASE_FILE || path.join(__dirname, '..', 'data', 'bookclub.db');
fs.mkdirSync(path.dirname(dbFile), { recursive: true });
const db = openDb(dbFile);

seed({ db, services: createServices({ db, hasher }) }).then((result) => {
  if (!result.seeded) {
    console.log('The demo data is already there, so nothing was added.');
  } else {
    console.log('Demo data added: 4 readers, 6 clubs, meetings over the coming weeks.');
  }
  console.log(`Sign in with ${result.emails.join(', ')} and the password ${result.password} (local demo accounts only).`);
});
