'use strict';

const express = require('express');
const { requireAuth } = require('./http');

// A fresh session id on every sign-in, so a session id planted before login is useless afterwards.
function startSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      return req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

function endSession(req) {
  return new Promise((resolve, reject) => req.session.destroy((err) => (err ? reject(err) : resolve())));
}

module.exports = function authRoutes({ auth }) {
  const router = express.Router();

  router.post('/auth/register', async (req, res) => {
    const user = await auth.register(req.body ?? {});
    await startSession(req, user.id);
    res.status(201).json(user);
  });

  router.post('/auth/login', async (req, res) => {
    const user = await auth.login(req.body ?? {});
    await startSession(req, user.id);
    res.json(user);
  });

  router.post('/auth/logout', async (req, res) => {
    await endSession(req);
    res.clearCookie('connect.sid');
    res.status(204).end();
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json(auth.getUser(req.userId));
  });

  return router;
};
