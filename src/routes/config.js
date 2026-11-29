'use strict';

const express = require('express');
const { TAGS } = require('../constants');

// What the browser needs to know before anyone signs in: whether Google sign-in is switched on,
// and the fixed tag list (kept in one place, on the server).
module.exports = function configRoutes({ google }) {
  const router = express.Router();
  router.get('/config', (req, res) => res.json({ google: Boolean(google), tags: TAGS }));
  return router;
};
