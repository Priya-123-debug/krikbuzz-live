// All environment variables are read here and nowhere else.
import { randomBytes } from 'node:crypto';

try { process.loadEnvFile(); } catch { /* no .env file: fine */ }

const env = process.env;
const isProduction = env.NODE_ENV === 'production';

if (isProduction && !env.JWT_SECRET) throw new Error('JWT_SECRET is required in production');
if (isProduction && !env.DATABASE_URL) throw new Error('DATABASE_URL is required in production');

export const config = {
  isProduction,
  port: Number(env.PORT) || 3000,
  databaseUrl: env.DATABASE_URL || '',
  databaseCaCert: env.DATABASE_CA_CERT || '',
  dataDir: env.DATA_DIR || '.data/pg',
  // Locally a random secret is fine: restarting just signs you out.
  jwtSecret: env.JWT_SECRET || randomBytes(32).toString('hex'),
  ballIntervalMs: Number(env.BALL_INTERVAL_MS) || 2500,
  llm: {
    apiKey: env.LLM_API_KEY || '',
    baseUrl: env.LLM_BASE_URL || 'https://api.groq.com/openai/v1',
    model: env.LLM_MODEL || 'openai/gpt-oss-20b',
    dailyLimit: Number(env.LLM_DAILY_LIMIT) || 900,
    perMinuteLimit: 25,
  },
};
