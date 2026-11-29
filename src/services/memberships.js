'use strict';

const { forbidden, notFound, conflict } = require('../errors');
const { inTransaction } = require('../data/db');

module.exports = function membershipsService({ db, repos, clubs }) {
  return {
    // Capacity check and insert share one transaction, so the last place cannot be taken twice.
    join(actorId, clubId) {
      return inTransaction(db, () => {
        const club = clubs.getClub(clubId);
        if (repos.memberships.exists(db, actorId, clubId)) throw conflict('You are already a member of this club.');
        if (repos.memberships.count(db, clubId) >= club.capacity) throw conflict('This club is full.');
        repos.memberships.insert(db, actorId, clubId);
        return { clubId, userId: actorId };
      });
    },

    // A user may only remove their own membership; there is no admin and the host cannot remove others.
    leave(actorId, clubId, targetUserId = actorId) {
      if (targetUserId !== actorId) throw forbidden('You can only leave a club yourself.');
      if (!repos.memberships.exists(db, actorId, clubId)) throw notFound('You are not a member of this club.');
      repos.memberships.remove(db, actorId, clubId);
    },

    myClubs(actorId) {
      return repos.memberships.clubsForUser(db, actorId);
    },
  };
};
