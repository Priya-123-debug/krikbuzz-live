import { AppError } from '../errors.js';

/** Puts the signed-in user on req.user, or answers 401. */
export const requireUser = (auth) => async (req, _res, next) => {
  const token = req.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  req.user = token ? await auth.userFromToken(token) : null;
  if (!req.user) throw new AppError(401, 'Please sign in first');
  next();
};

/** At most `max` requests per `windowMs` for each user (or IP address if not signed in). */
export function rateLimit({ max, windowMs }) {
  const counters = new Map();
  setInterval(() => {
    for (const [key, c] of counters) if (c.resetAt < Date.now()) counters.delete(key);
  }, windowMs).unref();

  return (req, res, next) => {
    const key = req.user ? `user:${req.user.id}` : `ip:${req.ip}`;
    const now = Date.now();
    let counter = counters.get(key);
    if (!counter || counter.resetAt < now) counters.set(key, counter = { count: 0, resetAt: now + windowMs });
    if (++counter.count > max) {
      res.set('Retry-After', String(Math.ceil((counter.resetAt - now) / 1000)));
      throw new AppError(429, 'Too many requests. Please wait a moment.');
    }
    next();
  };
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large' });
  console.error('[http]', err);
  res.status(500).json({ error: 'Something went wrong' });
}
