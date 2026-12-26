import { Router } from 'express';
import { rateLimit, requireUser } from '../middleware.js';

export function authRoutes({ auth }) {
  const router = Router();
  const limit = rateLimit({ max: 20, windowMs: 60_000 });

  router.post('/register', limit, async (req, res) => res.status(201).json(await auth.register(req.body ?? {})));
  router.post('/login', limit, async (req, res) => res.json(await auth.login(req.body ?? {})));
  router.post('/guest', limit, async (_req, res) => res.status(201).json(await auth.guest()));
  router.get('/me', requireUser(auth), (req, res) => res.json({ user: req.user }));
  return router;
}
