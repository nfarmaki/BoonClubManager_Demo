'use strict';

const { badRequest, unauthorized, forbidden, conflict } = require('../errors');
const { nonEmptyString } = require('./validate');

const MIN_PASSWORD = 8;
const publicUser = (u) => ({ id: u.id, email: u.email, displayName: u.display_name });

// hasher is injected ({ hash, verify }) so tests do not need the real bcrypt.
module.exports = function authService({ db, repos, hasher }) {
  return {
    async register({ email, password, displayName }) {
      const address = nonEmptyString(email, 'E-mail').toLowerCase();
      if (!address.includes('@')) throw badRequest('Enter a valid e-mail address.');
      if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
        throw badRequest(`Password must be at least ${MIN_PASSWORD} characters.`);
      }
      if (repos.users.findByEmail(db, address)) throw conflict('An account with this e-mail already exists.');
      const id = repos.users.insert(db, {
        email: address,
        passwordHash: await hasher.hash(password),
        displayName: displayName?.trim() || address.split('@')[0],
      });
      return publicUser(repos.users.findById(db, id));
    },

    async login({ email, password }) {
      const user = typeof email === 'string' ? repos.users.findByEmail(db, email.trim().toLowerCase()) : undefined;
      const ok = Boolean(user?.password_hash) && (await hasher.verify(String(password), user.password_hash));
      if (!ok) throw unauthorized('Invalid email or password.');
      return publicUser(user);
    },

    // Who is behind a session? A session whose user no longer exists is no session.
    getUser(id) {
      const user = repos.users.findById(db, id);
      if (!user) throw unauthorized('Please sign in to continue.');
      return publicUser(user);
    },

    // One person, one account: link by e-mail only when the provider says the address is verified.
    signInWithProvider({ provider, subject, email, emailVerified, displayName }) {
      const known = repos.users.findIdentity(db, provider, subject);
      if (known) return publicUser(repos.users.findById(db, known.user_id));
      if (!emailVerified) throw forbidden('The provider has not verified this e-mail address.');
      const address = email.trim().toLowerCase();
      const existing = repos.users.findByEmail(db, address);
      const userId = existing
        ? existing.id
        : repos.users.insert(db, { email: address, passwordHash: null, displayName: displayName || address.split('@')[0] });
      repos.users.insertIdentity(db, userId, provider, subject);
      return publicUser(repos.users.findById(db, userId));
    },
  };
};
