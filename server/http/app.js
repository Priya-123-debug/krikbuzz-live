import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AppError } from '../errors.js';
import { errorHandler } from './middleware.js';
import { authRoutes } from './routes/auth.js';
import { matchRoutes } from './routes/matches.js';

const clientDir = fileURLToPath(new URL('../../client/dist', import.meta.url));

export function createApp(services) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Render puts one proxy in front of us
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' ws: wss:",
    });
    next();
  });
  const allowedOrigins = (services.corsOrigin || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const isAllowed = origin && (
      allowedOrigins.includes('*') ||
      allowedOrigins.includes(origin) ||
      /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)
    );
    if (isAllowed) {
      res.set('Access-Control-Allow-Origin', allowedOrigins.includes('*') ? '*' : origin);
      res.set('Vary', 'Origin');
      res.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  });
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (_req, res) => {
    const { simulator, llm } = services;
    const lastBallMsAgo = Date.now() - simulator.lastBallAt;
    const ok = lastBallMsAgo < 15_000;
    res.status(ok ? 200 : 503).json({ ok, seq: simulator.state?.seq ?? 0, lastBallMsAgo, ai: llm.enabled });
  });
  app.use('/api/auth', authRoutes(services));
  app.use('/api/matches', matchRoutes(services));
  app.use('/api', (_req, _res, next) => next(new AppError(404, 'Not found')));

  if (existsSync(clientDir)) {
    app.use(express.static(clientDir));
    app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: clientDir }));
  }
  app.use(errorHandler);
  return app;
}
