'use strict';

const repos = require('../data/repos');
const clubsService = require('./clubs');
const membershipsService = require('./memberships');
const meetingsService = require('./meetings');
const authService = require('./auth');

// One place that wires the services. HTTP routes and MCP tools both receive the result of this,
// so they can only ever reach the data through the same rules.
function createServices({ db, hasher, now = () => new Date() }) {
  const clubs = clubsService({ db, repos });
  const memberships = membershipsService({ db, repos, clubs });
  const meetings = meetingsService({ db, repos, clubs, now });
  const auth = authService({ db, repos, hasher });
  return { clubs, memberships, meetings, auth };
}

module.exports = { createServices };
