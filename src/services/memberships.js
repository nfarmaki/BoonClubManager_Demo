'use strict';

const { forbidden, notFound, conflict } = require('../errors');

module.exports = function membershipsService({ db, repos, clubs }) {
  return {
    // Reading the club, counting its members and adding one happen in one transaction, and the club's
    // row is locked meanwhile, so the last place cannot be taken twice.
    join(actorId, clubId) {
      return db.transaction(async (tx) => {
        const club = await clubs.getClubForUpdate(clubId, tx);
        if (await repos.memberships.exists(tx, actorId, clubId)) throw conflict('You are already a member of this club.');
        if ((await repos.memberships.count(tx, clubId)) >= club.capacity) throw conflict('This club is full.');
        await repos.memberships.insert(tx, actorId, clubId);
        return { clubId, userId: actorId };
      });
    },

    // A user may only remove their own membership; there is no admin and the host cannot remove others.
    async leave(actorId, clubId, targetUserId = actorId) {
      if (targetUserId !== actorId) throw forbidden('You can only leave a club yourself.');
      if (!(await repos.memberships.exists(db, actorId, clubId))) throw notFound('You are not a member of this club.');
      await repos.memberships.remove(db, actorId, clubId);
    },

    myClubs(actorId) {
      return repos.memberships.clubsForUser(db, actorId);
    },
  };
};
