'use strict';

const bcrypt = require('bcryptjs');

const COST = 10;

// The real password hasher. Services receive it as an argument, so tests can use a fake one.
module.exports = {
  hash: (password) => bcrypt.hash(password, COST),
  verify: (password, hash) => bcrypt.compare(password, hash),
};
