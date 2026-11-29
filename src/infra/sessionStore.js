'use strict';

const repos = require('../data/repos');

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const SWEEP_EVERY_MS = 60 * 1000;

// Keeps browser sessions in the database, so signing in survives a restart or a redeploy and works
// across more than one server. express-session passes in its `Store` base class (it brings the
// regenerate and load helpers the app relies on); this class only supplies get, set, touch and destroy.
// Those use callbacks because that is the interface express-session speaks.
function createSessionStore({ db, Store, now = () => new Date(), ttlMs = WEEK_MS }) {
  const done = (promise, callback) => {
    promise.then((value) => callback(null, value), (error) => callback(error));
  };

  const expiryOf = (session) => (session?.cookie?.expires ? new Date(session.cookie.expires) : new Date(now().getTime() + ttlMs)).toISOString();

  let lastSweep = 0;
  // Expired sessions are never handed back (see get); this just stops them piling up.
  const sweep = async () => {
    if (now().getTime() - lastSweep < SWEEP_EVERY_MS) return;
    lastSweep = now().getTime();
    await repos.sessions.removeExpired(db, now().toISOString());
  };

  class DbSessionStore extends Store {
    get(sid, callback) {
      done((async () => {
        const row = await repos.sessions.find(db, sid);
        if (!row || Date.parse(row.expires_at) <= now().getTime()) return null;
        return JSON.parse(row.data);
      })(), callback);
    }

    set(sid, session, callback) {
      done((async () => {
        await repos.sessions.save(db, sid, JSON.stringify(session), expiryOf(session));
        await sweep();
      })(), callback);
    }

    touch(sid, session, callback) {
      done(repos.sessions.touch(db, sid, expiryOf(session)), callback);
    }

    destroy(sid, callback) {
      done(repos.sessions.remove(db, sid), callback);
    }
  }

  return new DbSessionStore();
}

module.exports = { createSessionStore };
