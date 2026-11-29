'use strict';

const { badRequest } = require('../errors');

function nonEmptyString(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw badRequest(`${field} is required.`);
  }
  return value.trim();
}

module.exports = { nonEmptyString };
