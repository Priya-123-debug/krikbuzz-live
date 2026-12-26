import { Router } from 'express';
import { AppError } from '../../errors.js';
import { BANDS } from '../../services/predictionService.js';
import { rateLimit, requireUser } from '../middleware.js';

export function matchRoutes({ auth, simulator, store, predictions, chat, ask }) {
  const router = Router();
  const signedIn = requireUser(auth);

  router.param('id', (_req, _res, next, id) => {
    next(id === simulator.matchId ? undefined : new AppError(404, 'Match not found'));
  });

  router.get('/', (_req, res) => res.json({ matches: [simulator.view()] }));
  router.get('/:id', (_req, res) => res.json({ match: simulator.view() }));

  // Older balls, for history or catch-up without a WebSocket.
  router.get('/:id/balls', async (req, res) => {
    const whole = (value, fallback) => (/^\d{1,9}$/.test(value ?? '') ? Number(value) : fallback);
    const limit = Math.min(whole(req.query.limit, 60), 200);
    const afterSeq = whole(req.query.afterSeq, Math.max(0, simulator.state.seq - limit));
    res.json({ balls: await store.ballsAfter(req.params.id, afterSeq, limit) });
  });

  router.get('/:id/predictions/options', (_req, res) => res.json({
    openOver: simulator.view().openOver,
    bands: BANDS.map(({ id, points }) => ({ id, points })),
  }));
  router.get('/:id/predictions/me', signedIn, async (req, res) => {
    res.json({ predictions: await predictions.mine(req.user.id), points: req.user.points });
  });
  router.post('/:id/predictions', signedIn, rateLimit({ max: 20, windowMs: 60_000 }), async (req, res) => {
    res.status(201).json({ prediction: await predictions.predict(req.user.id, req.body ?? {}) });
  });
  router.get('/:id/leaderboard', async (_req, res) => res.json({ leaders: await predictions.leaderboard() }));

  router.get('/:id/chat', async (_req, res) => res.json({ messages: await chat.recent() }));
  router.post('/:id/chat', signedIn, rateLimit({ max: 5, windowMs: 10_000 }), async (req, res) => {
    res.status(201).json({ message: await chat.send(req.user, req.body?.text) });
  });

  router.post('/:id/ask', signedIn, rateLimit({ max: 6, windowMs: 60_000 }), async (req, res) => {
    res.json(await ask.ask(req.body?.question));
  });
  return router;
}
