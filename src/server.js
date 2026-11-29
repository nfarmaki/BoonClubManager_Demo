'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { openDb } = require('./data/db');
const { createServices } = require('./services');
const { createApp } = require('./app');
const hasher = require('./infra/bcryptHasher');
const { createGoogleClient } = require('./infra/googleClient');
const { createGeminiClient } = require('./infra/geminiClient');

const production = process.env.NODE_ENV === 'production';
const sessionSecret = process.env.SESSION_SECRET || (production ? null : 'dev-only-secret');
if (!sessionSecret) {
  console.error('SESSION_SECRET must be set in production.');
  process.exit(1);
}

// Local development uses a SQLite file. Deployment switches to PostgreSQL in a later step.
const dbFile = process.env.DATABASE_FILE || path.join(__dirname, '..', 'data', 'bookclub.db');
fs.mkdirSync(path.dirname(dbFile), { recursive: true });

// The model feature is switched on only when a key exists; without one the app uses the manual fallback.
const modelClient = process.env.GEMINI_API_KEY
  ? createGeminiClient({ apiKey: process.env.GEMINI_API_KEY, model: process.env.MODEL_NAME || undefined })
  : null;

const services = createServices({ db: openDb(dbFile), hasher, modelClient });
const port = Number(process.env.PORT) || 3000;

// Google sign-in is switched on only when both credentials exist. The redirect address must match
// one registered in the Google console character for character.
const baseUrl = (process.env.PUBLIC_BASE_URL || `http://localhost:${port}`).replace(/\/$/, '');
const google =
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? createGoogleClient({
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        redirectUri: `${baseUrl}/api/auth/google/callback`,
      })
    : null;

const app = createApp({ services, sessionSecret, secureCookies: production, google });

app.listen(port, () => console.log(`Book Club Manager listening on port ${port}`));
