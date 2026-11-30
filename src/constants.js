'use strict';

// The fixed tag list from SPEC.md. The model feature may only return these.
const TAGS = ['characters', 'themes', 'plot', 'setting', 'writing-style', 'history', 'ethics', 'relationships'];

// The most members one club may have. A reading circle is a conversation, so it stays small.
const MAX_CAPACITY = 50;

// How long each piece of text may be, so one record cannot swamp a screen or the database.
const LIMITS = {
  clubName: 100,
  clubDescription: 1000,
  bookTitle: 200,
  bookAuthor: 100,
  meetingTopic: 200,
  meetingPlace: 200,
  question: 300,
  displayName: 60,
  email: 254,
  passwordBytes: 72, // bcrypt only reads the first 72 bytes, so anything longer would be silently ignored
};

// A meeting may be planned this far ahead, and no further.
const MAX_MEETING_YEARS_AHEAD = 2;

// The largest id a PostgreSQL integer column can hold; anything bigger cannot exist.
const MAX_ID = 2147483647;

// What a person may pick for their avatar. The service rejects anything not on these lists, so the
// database only ever holds these keys. public/js/avatars.js draws one picture per icon key.
const AVATAR_ICONS = Object.freeze(['open-book', 'book-stack', 'closed-book', 'bookmark', 'bookmarks', 'quill', 'pencil', 'pen-nib', 'notebook', 'glasses', 'quotation', 'library', 'teacup', 'candle', 'lamp', 'key']);
const AVATAR_COLORS = Object.freeze(['crimson', 'forest', 'navy', 'plum', 'brass', 'slate']);

module.exports = { AVATAR_ICONS, AVATAR_COLORS, TAGS, MAX_CAPACITY, LIMITS, MAX_MEETING_YEARS_AHEAD, MAX_ID };
