# Krikbuzz Live

A real-time cricket match centre: live score, ball-by-ball feed, predictions, leaderboard, fan chat, and "Ask the match" with AI. The `demo` match runs continuously. Teams and players are fictional.

**Stack:** React 19, Vite, Express 5, Node.js (>=22), WebSocket (`ws`), PostgreSQL (`pg` / embedded PGlite locally), any OpenAI-compatible LLM (Groq by default).

**Read next:** [Architecture](ARCHITECTURE.md) · [High Level Design](docs/HLD.md) · [Low Level Design](docs/LLD.md) · [Free Hosting](docs/DEPLOY.md)

## Setup & Run Locally

Requires **Node.js 22 or newer**. No external database or API key is needed locally.

**Quick start:**
- **Windows:** Double-click `start.bat` ([Windows guide](docs/RUN-ON-WINDOWS.txt))
- **Mac / Linux:** Run `bash start.command`

**Manual start:**
```bash
npm install
npm run build
npm start          # http://localhost:3000
```

For development, run `npm run dev:server` and `npm run dev:client` in two terminals and open `http://localhost:5173`.

## Environment Variables (`.env.example`)

Copy `.env.example` to `.env` for local configuration. All values are optional locally.

| Variable | Default / Example | Description |
|---|---|---|
| `PORT` | `3000` | HTTP and WebSocket server port |
| `DATABASE_URL` | *(empty)* | Empty uses embedded Postgres (PGlite) in `./.data`. Set to a Postgres URL in production. |
| `JWT_SECRET` | *(empty)* | Required in production. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `LLM_API_KEY` | *(empty)* | Optional OpenAI-compatible API key. Empty uses built-in fallbacks. |
| `LLM_BASE_URL` | `https://api.groq.com/openai/v1` | LLM API base URL |
| `LLM_MODEL` | `openai/gpt-oss-20b` | LLM model name |
| `LLM_DAILY_LIMIT` | `900` | Daily LLM call budget |
| `BALL_INTERVAL_MS` | `2500` | Delay between simulated balls in ms |

## Test Logins

No hardcoded passwords are stored in the repository. You can:
- **Guest sign-in:** Click **Continue as guest** in the app (`POST /api/auth/guest`).
- **Create an account:** Register any unique username and password (`POST /api/auth/register`).

## Feature Status

| Feature | Status | Notes |
|---|---|---|
| Live scorecard & ball-by-ball feed | Done | Pushed over WebSocket (`/ws`) |
| Reconnect & gap catch-up | Done | Sequence-based sync (`lastSeq`), 600-ball buffer |
| Over-by-over predictions & leaderboard | Done | Server-validated, transactional settlement |
| Fan chat with moderation | Done | Rule-based filtering + optional AI moderation |
| AI commentary & "Ask the match" | Done | Works with or without `LLM_API_KEY` via fallbacks |
| Automated tests | Done | `npm test` — 19 passing tests |

## API Endpoints

- `GET /api/health`
- `POST /api/auth/register`, `/api/auth/login`, `/api/auth/guest`, `GET /api/auth/me`
- `GET /api/matches`, `/api/matches/demo`, `/api/matches/demo/balls?afterSeq=&limit=`
- `GET /api/matches/demo/predictions/options`, `POST /api/matches/demo/predictions`, `GET /api/matches/demo/predictions/me`
- `GET /api/matches/demo/leaderboard`
- `GET, POST /api/matches/demo/chat`
- `POST /api/matches/demo/ask`
- WebSocket: `/ws`

## Check & Test

```bash
npm test                     # engine, client feed, and full server tests
npm run loadtest -- 1000 20  # 1,000 simulated fans for 20 seconds (server running)
npm run fakefans             # 20 simulated fans chat & predict locally (server running)
```

To test catch-up recovery, click **Test lost network**, wait for a few balls, then click **Go back online**.

## AI Usage Log

| Area | Tool | Purpose |
|---|---|---|
| Runtime AI features | OpenAI-compatible LLM (Groq default) | Enhanced wicket/six commentary, Q&A answers, and chat moderation (with non-AI fallbacks) |
| Documentation & git setup | Antigravity | Verified build/tests, resolved port 3000 conflict, initialized repo, and drafted `ARCHITECTURE.md` and `README.md` |
