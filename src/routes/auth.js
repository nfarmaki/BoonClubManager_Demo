'use strict';

const express = require('express');
const { requireAuth, startSession, endSession } = require('./http');

module.exports = function authRoutes({ auth }) {
  const router = express.Router();

  router.post('/auth/register', async (req, res) => {
    const user = await auth.register(req.body ?? {});
    await startSession(req, user.id);
    res.status(201).json(user);
  });

  router.post('/auth/login', async (req, res) => {
    const user = await auth.login(req.body ?? {}, { address: req.ip });
    await startSession(req, user.id);
    res.json(user);
  });

  router.post('/auth/logout', async (req, res) => {
    await endSession(req);
    res.clearCookie('connect.sid');
    res.status(204).end();
  });

  router.get('/me', requireAuth, async (req, res) => {
    res.json(await auth.getUser(req.userId));
  });

  // A token for the MCP server (or another client). It is returned once and acts as the signed-in user only.
  router.post('/me/tokens', requireAuth, async (req, res) => {
    res.status(201).json(await auth.createToken(req.userId));
  });

  return router;
};
