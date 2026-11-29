'use strict';

const { badRequest, forbidden, notFound, conflict } = require('../errors');
const { nonEmptyString } = require('./validate');

module.exports = function clubsService({ db, repos }) {
  function parseClubInput(input) {
    const name = nonEmptyString(input.name, 'Club name');
    const description = typeof input.description === 'string' ? input.description.trim() : '';
    if (!Number.isInteger(input.capacity) || input.capacity < 1) {
      throw badRequest('Capacity must be a whole number of 1 or more.');
    }
    const currentBookId = input.currentBookId ?? null;
    if (currentBookId !== null && !repos.books.findById(db, currentBookId)) {
      throw badRequest('That book does not exist.');
    }
    return { name, description, capacity: input.capacity, currentBookId };
  }

  function getClub(id) {
    const club = repos.clubs.findById(db, id);
    if (!club) throw notFound('Club not found.');
    return club;
  }

  // The ownership rule: every host-only action goes through here.
  function getClubAsHost(actorId, id) {
    const club = getClub(id);
    if (club.host_id !== actorId) throw forbidden('Only the host can change this club.');
    return club;
  }

  return {
    getClub,
    getClubAsHost,

    createBook(actorId, input) {
      const title = nonEmptyString(input.title, 'Book title');
      const author = nonEmptyString(input.author, 'Author');
      const id = repos.books.insert(db, { title, author, createdBy: actorId });
      return repos.books.findById(db, id);
    },

    createClub(actorId, input) {
      const fields = parseClubInput(input);
      const id = repos.clubs.insert(db, { hostId: actorId, ...fields });
      return repos.clubs.findById(db, id);
    },

    updateClub(actorId, id, input) {
      getClubAsHost(actorId, id);
      const fields = parseClubInput(input);
      if (fields.capacity < repos.memberships.count(db, id)) {
        throw conflict('Capacity cannot be lower than the current number of members.');
      }
      repos.clubs.update(db, id, fields);
      return repos.clubs.findById(db, id);
    },

    deleteClub(actorId, id) {
      getClubAsHost(actorId, id);
      repos.clubs.remove(db, id);
    },

    listOpenClubs() {
      return repos.clubs.listOpen(db).map((c) => ({ ...c, free_places: c.capacity - c.member_count }));
    },

    // The clubs a user runs, full ones included, so a host can always reach their own clubs.
    listHostedClubs(actorId) {
      return repos.clubs.listHostedBy(db, actorId).map((c) => ({ ...c, free_places: c.capacity - c.member_count }));
    },
  };
};
