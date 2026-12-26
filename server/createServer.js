// Builds every part and connects them. Tests use this too, with an in-memory database.
import { createServer as createHttpServer } from 'node:http';
import { openDatabase } from './db/index.js';
import { createApp } from './http/app.js';
import { createHub } from './realtime/hub.js';
import { startAiCommentator } from './services/aiCommentator.js';
import { createAskService } from './services/askService.js';
import { createAuthService } from './services/authService.js';
import { ChatService } from './services/chatService.js';
import { createLlm } from './services/llm.js';
import { createMatchStore } from './services/matchStore.js';
import { createPredictionService } from './services/predictionService.js';
import { Simulator } from './services/simulator.js';

const MATCH_ID = 'demo';

export async function createServer(config, overrides = {}) {
  const db = await openDatabase(config);
  const store = createMatchStore(db);
  const llm = overrides.llm ?? createLlm(config.llm);
  const simulator = new Simulator({
    matchId: MATCH_ID, store, intervalMs: config.ballIntervalMs, nextOutcome: overrides.nextOutcome,
  });
  const chat = new ChatService({ db, llm, matchId: MATCH_ID });

  const server = createHttpServer(createApp({
    simulator, store, llm, chat,
    corsOrigin: config.corsOrigin,
    auth: createAuthService(db, config.jwtSecret),
    predictions: createPredictionService(db, simulator),
    ask: createAskService({ simulator, llm }),
  }));
  const hub = createHub({ server, simulator, chat, matchId: MATCH_ID });
  startAiCommentator({ simulator, llm, countViewers: hub.countViewers });

  await simulator.start(); // the match is ready before the first fan can connect
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, '0.0.0.0', resolve);
  });

  return {
    db, simulator, hub,
    port: server.address().port,
    async close() {
      simulator.stop();
      hub.close();
      await new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
      while (simulator.busy) await new Promise((r) => setTimeout(r, 10)); // let the last save finish
      await db.close();
    },
  };
}
