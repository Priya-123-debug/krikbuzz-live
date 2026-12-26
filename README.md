# Krikbuzz Live

A real-time cricket match centre: live score, ball-by-ball feed, predictions, leaderboard, fan chat and
"Ask the match" with AI. The `demo` match never stops. Teams and players are fictional.

**Stack:** React, Express, Node.js, WebSocket (`ws`), Postgres, any OpenAI-compatible LLM (Groq by default).

**Read next:** [High level design](docs/HLD.md) · [Low level design](docs/LLD.md) · [Free hosting](docs/DEPLOY.md)

## Run it

You need Node 22 or newer. No database or API key is needed locally.

**Easiest:** on a Mac, double-click `start.command`. On Mac or Linux you can also run `bash start.command`.
On Windows, double-click `start.bat` ([Windows guide](docs/RUN-ON-WINDOWS.txt)).
It installs, builds, starts the app and opens the browser. Or do it by hand:

```bash
npm install
npm run build
npm start          # http://localhost:3000
```

For development, run `npm run dev:server` and `npm run dev:client` in two terminals and open http://localhost:5173.
To turn on AI, copy `.env.example` to `.env` and set `LLM_API_KEY`.

## Check it

```bash
npm test                     # engine, client feed and full server tests
npm run loadtest -- 1000 20  # 1,000 fake fans for 20 seconds (server must be running)
npm run fakefans             # 20 fake fans chat and predict in your local app (server must be running)
```

To see the catch-up feature, press **Test lost network**, wait for a few balls, then press **Go back online**.
