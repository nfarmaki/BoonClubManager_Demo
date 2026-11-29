'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { openDb } = require('./data/db');
const { createServices } = require('./services');
const { createApp } = require('./app');
const hasher = require('./infra/bcryptHasher');

const production = process.env.NODE_ENV === 'production';
const sessionSecret = process.env.SESSION_SECRET || (production ? null : 'dev-only-secret');
if (!sessionSecret) {
  console.error('SESSION_SECRET must be set in production.');
  process.exit(1);
}

// Local development uses a SQLite file. Deployment switches to PostgreSQL in a later step.
const dbFile = process.env.DATABASE_FILE || path.join(__dirname, '..', 'data', 'bookclub.db');
fs.mkdirSync(path.dirname(dbFile), { recursive: true });

const services = createServices({ db: openDb(dbFile), hasher });
const app = createApp({ services, sessionSecret, secureCookies: production });

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`Book Club Manager listening on port ${port}`));
