'use strict';

const { badRequest, forbidden, notFound } = require('../errors');
const { TAGS, LIMITS, MAX_MEETING_YEARS_AHEAD } = require('../constants');
const { nonEmptyString } = require('./validate');

const MAX_QUESTIONS = 10;
const MAX_TAGS = 2;

module.exports = function meetingsService({ db, repos, clubs, now }) {
  function parseMeetingInput(input) {
    const time = Date.parse(input.startsAt);
    if (Number.isNaN(time)) throw badRequest('Start time must be a valid date and time.');
    if (time > now().getTime() + MAX_MEETING_YEARS_AHEAD * 365 * 24 * 3600 * 1000) {
      throw badRequest('A meeting can be at most two years ahead.');
    }
    const topic = nonEmptyString(input.topic, 'Topic', LIMITS.meetingTopic);
    const placeOrLink = nonEmptyString(input.placeOrLink, 'Place or link', LIMITS.meetingPlace);
    const questions = input.questions ?? [];
    const tags = input.tags ?? [];
    const questionsOk =
      Array.isArray(questions) && questions.length <= MAX_QUESTIONS && questions.every((q) => typeof q === 'string' && q.trim() !== '');
    if (!questionsOk) throw badRequest('Questions must be a list of non-empty texts.');
    if (questions.some((q) => q.trim().length > LIMITS.question)) {
      throw badRequest(`Each question must be at most ${LIMITS.question} characters.`);
    }
    const tagsOk = Array.isArray(tags) && tags.length <= MAX_TAGS && tags.every((t) => TAGS.includes(t));
    if (!tagsOk) throw badRequest('Tags must be at most 2 from the allowed list.');
    return {
      time,
      fields: { startsAt: new Date(time).toISOString(), placeOrLink, topic, questions: questions.map((q) => q.trim()), tags: [...new Set(tags)] },
    };
  }

  async function getMeetingAsHost(actorId, meetingId) {
    const meeting = await repos.meetings.findById(db, meetingId);
    if (!meeting) throw notFound('Meeting not found.');
    await clubs.getClubAsHost(actorId, meeting.club_id);
    return meeting;
  }

  const present = (m) => ({ ...m, questions: JSON.parse(m.questions), tags: JSON.parse(m.tags) });

  return {
    getMeetingAsHost,

    async createMeeting(actorId, clubId, input) {
      await clubs.getClubAsHost(actorId, clubId);
      const { time, fields } = parseMeetingInput(input);
      if (time <= now().getTime()) throw badRequest('A meeting must start in the future.');
      const id = await repos.meetings.insert(db, { clubId, ...fields });
      return present(await repos.meetings.findById(db, id));
    },

    async updateMeeting(actorId, meetingId, input) {
      await getMeetingAsHost(actorId, meetingId);
      const { fields } = parseMeetingInput(input);
      await repos.meetings.update(db, meetingId, fields);
      return present(await repos.meetings.findById(db, meetingId));
    },

    async deleteMeeting(actorId, meetingId) {
      await getMeetingAsHost(actorId, meetingId);
      await repos.meetings.remove(db, meetingId);
    },

    // A club's meetings are for its host and its members only.
    async listForClub(actorId, clubId) {
      const club = await clubs.getClub(clubId);
      if (club.host_id !== actorId && !(await repos.memberships.exists(db, actorId, clubId))) {
        throw forbidden('Only the host and the members can see this club\'s meetings.');
      }
      return (await repos.meetings.listForClub(db, clubId)).map(present);
    },

    // The calendar: past and future meetings of the clubs this user hosts or belongs to.
    async listCalendar(actorId) {
      return (await repos.meetings.listCalendar(db, actorId)).map(present);
    },

    async listUpcomingForUser(actorId) {
      return (await repos.meetings.listUpcomingForUser(db, actorId, now().toISOString())).map(present);
    },
  };
};
