'use strict';

const { badRequest } = require('../errors');

function nonEmptyString(value, field, max) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw badRequest(`${field} is required.`);
  }
  const text = value.trim();
  if (max !== undefined && text.length > max) throw badRequest(`${field} must be at most ${max} characters.`);
  return text;
}

module.exports = { nonEmptyString };
