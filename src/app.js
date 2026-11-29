'use strict';

const express = require('express');
const session = require('express-session');
const authRoutes = require('./routes/auth');
const googleRoutes = require('./routes/google');
const clubRoutes = require('./routes/clubs');
const { apiNotFound, errorHandler } = require('./routes/http');

// Builds the Express app around ready-made services. Nothing here reads the environment,
// so tests can build an app with a fake clock, a fake hasher and a throwaway database.
function createApp({ services, sessionSecret, secureCookies = false, google = null, logger = console }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(
    session({
      name: 'connect.sid',
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: 'lax', secure: secureCookies, maxAge: 7 * 24 * 60 * 60 * 1000 },
    }),
  );

  app.use('/api', authRoutes(services), googleRoutes({ google, auth: services.auth }), clubRoutes(services), apiNotFound);
  app.use(errorHandler(logger));
  return app;
}

module.exports = { createApp };
