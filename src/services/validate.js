'use strict';

const { badRequest } = require('../errors');
const { LIMITS } = require('../constants');

const MIN_PASSWORD = 8;

function nonEmptyString(value, field, max) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw badRequest(`${field} is required.`);
  }
  const text = value.trim();
  if (max !== undefined && text.length > max) throw badRequest(`${field} must be at most ${max} characters.`);
  return text;
}

// One rule for every new password, whether it is chosen at sign-up or on the profile page.
function checkNewPassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    throw badRequest(`Password must be at least ${MIN_PASSWORD} characters.`);
  }
  if (Buffer.byteLength(password) > LIMITS.passwordBytes) {
    throw badRequest(`Password must be at most ${LIMITS.passwordBytes} bytes long (about that many characters; accented letters and emoji count extra).`);
  }
  return password;
}

module.exports = { nonEmptyString, checkNewPassword };
