'use strict';

// Did the database refuse an insert because the value already exists? SQLite words it as a message,
// PostgreSQL gives the code 23505. Services use this to answer with a 409 instead of a crash when two
// requests race for the same e-mail.
const isUniqueViolation = (error) => error?.code === '23505' || /UNIQUE constraint failed/i.test(error?.message ?? '');

module.exports = { isUniqueViolation };
