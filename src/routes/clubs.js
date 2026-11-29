'use strict';

const express = require('express');
const { requireAuth, idParam } = require('./http');

module.exports = function clubRoutes({ clubs, memberships, meetings, assistant }) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/clubs', (req, res) => res.json(clubs.listOpenClubs()));
  router.post('/clubs', (req, res) => res.status(201).json(clubs.createClub(req.userId, req.body ?? {})));
  router.get('/clubs/:id', (req, res) => res.json(clubs.getClub(idParam(req.params.id))));
  router.put('/clubs/:id', (req, res) => res.json(clubs.updateClub(req.userId, idParam(req.params.id), req.body ?? {})));
  router.delete('/clubs/:id', (req, res) => {
    clubs.deleteClub(req.userId, idParam(req.params.id));
    res.status(204).end();
  });

  router.post('/books', (req, res) => res.status(201).json(clubs.createBook(req.userId, req.body ?? {})));

  router.post('/clubs/:id/members', (req, res) => {
    res.status(201).json(memberships.join(req.userId, idParam(req.params.id)));
  });
  router.delete('/clubs/:id/members/:userId', (req, res) => {
    memberships.leave(req.userId, idParam(req.params.id), idParam(req.params.userId, 'user id'));
    res.status(204).end();
  });

  router.get('/me/hosted-clubs', (req, res) => res.json(clubs.listHostedClubs(req.userId)));
  router.get('/clubs/:id/meetings', (req, res) => res.json(meetings.listForClub(req.userId, idParam(req.params.id))));
  router.get('/me/clubs', (req, res) => res.json(memberships.myClubs(req.userId)));
  router.get('/me/calendar', (req, res) => res.json(meetings.listCalendar(req.userId)));
  router.get('/me/meetings', (req, res) => res.json(meetings.listUpcomingForUser(req.userId)));

  router.post('/clubs/:id/meetings', (req, res) => {
    res.status(201).json(meetings.createMeeting(req.userId, idParam(req.params.id), req.body ?? {}));
  });
  // A draft for the host to edit; nothing is saved here.
  router.post('/clubs/:id/meeting-suggestions', async (req, res) => {
    res.json(await assistant.suggest(req.userId, idParam(req.params.id), req.body?.notes));
  });
  router.put('/meetings/:id', (req, res) => {
    res.json(meetings.updateMeeting(req.userId, idParam(req.params.id), req.body ?? {}));
  });
  router.delete('/meetings/:id', (req, res) => {
    meetings.deleteMeeting(req.userId, idParam(req.params.id));
    res.status(204).end();
  });

  return router;
};
