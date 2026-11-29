'use strict';

const express = require('express');
const { requireAuth, idParam } = require('./http');

module.exports = function clubRoutes({ clubs, memberships, meetings, assistant }) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/clubs', async (req, res) => res.json(await clubs.listOpenClubs()));
  router.post('/clubs', async (req, res) => res.status(201).json(await clubs.createClub(req.userId, req.body ?? {})));
  router.get('/clubs/:id', async (req, res) => res.json(await clubs.getClub(idParam(req.params.id))));
  router.put('/clubs/:id', async (req, res) => res.json(await clubs.updateClub(req.userId, idParam(req.params.id), req.body ?? {})));
  router.delete('/clubs/:id', async (req, res) => {
    await clubs.deleteClub(req.userId, idParam(req.params.id));
    res.status(204).end();
  });

  router.post('/books', async (req, res) => res.status(201).json(await clubs.createBook(req.userId, req.body ?? {})));

  router.post('/clubs/:id/members', async (req, res) => {
    res.status(201).json(await memberships.join(req.userId, idParam(req.params.id)));
  });
  router.delete('/clubs/:id/members/:userId', async (req, res) => {
    await memberships.leave(req.userId, idParam(req.params.id), idParam(req.params.userId, 'user id'));
    res.status(204).end();
  });

  router.get('/me/hosted-clubs', async (req, res) => res.json(await clubs.listHostedClubs(req.userId)));
  router.get('/clubs/:id/meetings', async (req, res) => res.json(await meetings.listForClub(req.userId, idParam(req.params.id))));
  router.get('/me/clubs', async (req, res) => res.json(await memberships.myClubs(req.userId)));
  router.get('/me/calendar', async (req, res) => res.json(await meetings.listCalendar(req.userId)));
  router.get('/me/meetings', async (req, res) => res.json(await meetings.listUpcomingForUser(req.userId)));

  router.post('/clubs/:id/meetings', async (req, res) => {
    res.status(201).json(await meetings.createMeeting(req.userId, idParam(req.params.id), req.body ?? {}));
  });
  // A draft for the host to edit; nothing is saved here.
  router.post('/clubs/:id/meeting-suggestions', async (req, res) => {
    res.json(await assistant.suggest(req.userId, idParam(req.params.id), req.body?.notes));
  });
  router.put('/meetings/:id', async (req, res) => {
    res.json(await meetings.updateMeeting(req.userId, idParam(req.params.id), req.body ?? {}));
  });
  router.delete('/meetings/:id', async (req, res) => {
    await meetings.deleteMeeting(req.userId, idParam(req.params.id));
    res.status(204).end();
  });

  return router;
};
