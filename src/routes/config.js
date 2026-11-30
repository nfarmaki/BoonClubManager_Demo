'use strict';

const express = require('express');
const { TAGS, MAX_CAPACITY, LIMITS, AVATAR_ICONS, AVATAR_COLORS } = require('../constants');

// What the browser needs to know before anyone signs in: whether Google sign-in is switched on,
// the fixed tag list, the largest member limit and how long each text may be and which avatar icons and colours exist (kept in one place, on the server).
module.exports = function configRoutes({ google }) {
  const router = express.Router();
  router.get('/config', (req, res) => res.json({ google: Boolean(google), tags: TAGS, maxCapacity: MAX_CAPACITY, limits: LIMITS, avatars: { icons: AVATAR_ICONS, colors: AVATAR_COLORS } }));
  return router;
};
