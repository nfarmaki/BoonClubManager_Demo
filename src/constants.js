'use strict';

// The fixed tag list from SPEC.md. The model feature may only return these.
const TAGS = ['characters', 'themes', 'plot', 'setting', 'writing-style', 'history', 'ethics', 'relationships'];

// The most members one club may have. A reading circle is a conversation, so it stays small.
const MAX_CAPACITY = 50;

module.exports = { TAGS, MAX_CAPACITY };
