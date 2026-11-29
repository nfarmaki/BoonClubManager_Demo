'use strict';

// The only place SQL lives. Each function takes the db handle first.

const users = {
  findByEmail: (db, email) => db.prepare('SELECT * FROM users WHERE email = ?').get(email),
  findById: (db, id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id),
  insert: (db, { email, passwordHash, displayName }) =>
    Number(db.prepare('INSERT INTO users (email, password_hash, display_name) VALUES (?, ?, ?)').run(email, passwordHash, displayName).lastInsertRowid),
  findIdentity: (db, provider, subject) =>
    db.prepare('SELECT * FROM auth_identities WHERE provider = ? AND provider_subject = ?').get(provider, subject),
  insertIdentity: (db, userId, provider, subject) =>
    db.prepare('INSERT INTO auth_identities (user_id, provider, provider_subject) VALUES (?, ?, ?)').run(userId, provider, subject),
};

const tokens = {
  insert: (db, { tokenHash, userId, expiresAt }) =>
    db.prepare('INSERT INTO session_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(tokenHash, userId, expiresAt),
  findByHash: (db, tokenHash) => db.prepare('SELECT * FROM session_tokens WHERE token_hash = ?').get(tokenHash),
};

const books = {
  findById: (db, id) => db.prepare('SELECT * FROM books WHERE id = ?').get(id),
  insert: (db, { title, author, createdBy }) =>
    Number(db.prepare('INSERT INTO books (title, author, created_by) VALUES (?, ?, ?)').run(title, author, createdBy).lastInsertRowid),
};

// Every club read carries its current book and how many members it has, so screens need no second request.
const CLUB_SELECT = `SELECT c.*, b.title AS book_title, b.author AS book_author, u.display_name AS host_name,
         (SELECT COUNT(*) FROM club_memberships m WHERE m.club_id = c.id) AS member_count
    FROM clubs c
    LEFT JOIN books b ON b.id = c.current_book_id
    JOIN users u ON u.id = c.host_id`;

const clubs = {
  findById: (db, id) => db.prepare(`${CLUB_SELECT} WHERE c.id = ?`).get(id),
  insert: (db, { hostId, currentBookId, name, description, capacity }) =>
    Number(
      db.prepare('INSERT INTO clubs (host_id, current_book_id, name, description, capacity) VALUES (?, ?, ?, ?, ?)')
        .run(hostId, currentBookId, name, description, capacity).lastInsertRowid,
    ),
  update: (db, id, { currentBookId, name, description, capacity }) =>
    db.prepare('UPDATE clubs SET current_book_id = ?, name = ?, description = ?, capacity = ? WHERE id = ?')
      .run(currentBookId, name, description, capacity, id),
  remove: (db, id) => db.prepare('DELETE FROM clubs WHERE id = ?').run(id),
  listOpen: (db) => db.prepare(`SELECT * FROM (${CLUB_SELECT}) WHERE member_count < capacity ORDER BY id`).all(),
  listHostedBy: (db, hostId) => db.prepare(`${CLUB_SELECT} WHERE c.host_id = ? ORDER BY c.id`).all(hostId),
};

const memberships = {
  count: (db, clubId) => db.prepare('SELECT COUNT(*) AS n FROM club_memberships WHERE club_id = ?').get(clubId).n,
  exists: (db, userId, clubId) =>
    Boolean(db.prepare('SELECT 1 AS x FROM club_memberships WHERE user_id = ? AND club_id = ?').get(userId, clubId)),
  insert: (db, userId, clubId) => db.prepare('INSERT INTO club_memberships (user_id, club_id) VALUES (?, ?)').run(userId, clubId),
  remove: (db, userId, clubId) => db.prepare('DELETE FROM club_memberships WHERE user_id = ? AND club_id = ?').run(userId, clubId),
  clubsForUser: (db, userId) =>
    db.prepare(
      `SELECT s.* FROM (${CLUB_SELECT}) s JOIN club_memberships m ON m.club_id = s.id WHERE m.user_id = ? ORDER BY s.id`,
    ).all(userId),
};

const meetings = {
  findById: (db, id) => db.prepare('SELECT * FROM meetings WHERE id = ?').get(id),
  insert: (db, { clubId, startsAt, placeOrLink, topic, questions, tags }) =>
    Number(
      db.prepare('INSERT INTO meetings (club_id, starts_at, place_or_link, topic, questions, tags) VALUES (?, ?, ?, ?, ?, ?)')
        .run(clubId, startsAt, placeOrLink, topic, JSON.stringify(questions), JSON.stringify(tags)).lastInsertRowid,
    ),
  update: (db, id, { startsAt, placeOrLink, topic, questions, tags }) =>
    db.prepare('UPDATE meetings SET starts_at = ?, place_or_link = ?, topic = ?, questions = ?, tags = ? WHERE id = ?')
      .run(startsAt, placeOrLink, topic, JSON.stringify(questions), JSON.stringify(tags), id),
  remove: (db, id) => db.prepare('DELETE FROM meetings WHERE id = ?').run(id),
  listForClub: (db, clubId) => db.prepare('SELECT * FROM meetings WHERE club_id = ? ORDER BY starts_at').all(clubId),
  listUpcomingForUser: (db, userId, nowIso) =>
    db.prepare(
      `SELECT mt.* FROM meetings mt
         JOIN club_memberships m ON m.club_id = mt.club_id
        WHERE m.user_id = ? AND mt.starts_at > ?
        ORDER BY mt.starts_at`,
    ).all(userId, nowIso),
  // Every meeting, past and future, of the clubs this user hosts or has joined, for the calendar.
  listCalendar: (db, userId) =>
    db.prepare(
      `SELECT mt.*, c.name AS club_name,
              CASE WHEN c.host_id = ? THEN 'host' ELSE 'member' END AS role
         FROM meetings mt JOIN clubs c ON c.id = mt.club_id
        WHERE c.host_id = ?
           OR EXISTS (SELECT 1 FROM club_memberships m WHERE m.club_id = c.id AND m.user_id = ?)
        ORDER BY mt.starts_at, mt.id`,
    ).all(userId, userId, userId),
};

module.exports = { users, tokens, books, clubs, memberships, meetings };
