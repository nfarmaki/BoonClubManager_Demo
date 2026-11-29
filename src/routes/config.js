'use strict';

const express = require('express');
const { TAGS, MAX_CAPACITY } = require('../constants');

// What the browser needs to know before anyone signs in: whether Google sign-in is switched on,
// the fixed tag list and the largest member limit (kept in one place, on the server).
module.exports = function configRoutes({ google }) {
  const router = express.Router();
  router.get('/config', (req, res) => res.json({ google: Boolean(google), tags: TAGS, maxCapacity: MAX_CAPACITY }));
  return router;
};
