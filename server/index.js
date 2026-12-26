import { config } from './config.js';
import { createServer } from './createServer.js';

const app = await createServer(config);
console.log(`Krikbuzz Live is running on http://localhost:${app.port}`);
console.log(`AI: ${config.llm.apiKey ? config.llm.model : 'off (using built-in fallbacks)'}`);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    setTimeout(() => process.exit(1), 8000).unref();
    await app.close();
    process.exit(0);
  });
}
