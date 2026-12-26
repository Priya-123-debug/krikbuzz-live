# Architecture

This document summarizes the system architecture, data model, and key engineering trade-offs for **Krikbuzz Live**.
For deeper walkthroughs, see [docs/HLD.md](docs/HLD.md) and [docs/LLD.md](docs/LLD.md).

## 1. System Diagram

```mermaid
flowchart TB
    Client["React Client (Browser)"]
    subgraph Server["Node.js / Express Server (Render)"]
        REST["REST API (/api/*)"]
        WS["WebSocket Hub (/ws)"]
        Services["Services (auth, predictions, chat, ask, AI commentator)"]
        Sim["Ball Simulator (every 2.5s)"]
        Engine["Pure Match Engine"]
    end
    DB["PostgreSQL (Supabase / PGlite locally)"]
    LLM["OpenAI-compatible LLM (Groq, optional)"]

    Client -- "REST: actions (auth, predict, chat, ask)" --> REST
    WS -- "WebSocket: live balls, sync, commentary, chat" --> Client
    REST --> Services
    Services --> Sim
    Sim --> Engine
    Sim -- "save ball + state + settle predictions" --> DB
    Sim -- "new ball event" --> WS
    Services --> DB
    Services -. "fallback if unavailable" .-> LLM
```

### Existing Visual Diagrams
- High-level design: [docs/hld.png](docs/hld.png)
- Ball flow: [docs/lld-ball-flow.png](docs/lld-ball-flow.png)
- Database schema: [docs/lld-database.png](docs/lld-database.png)
- Module layout: [docs/lld-modules.png](docs/lld-modules.png)

## 2. Data Model

```
users 1 ----- many predictions      matches 1 ----- many balls
users 1 ----- many chat_messages
```

| Table | Key Columns | Constraints & Notes |
|---|---|---|
| `users` | `name`, `password_hash`, `points` | Unique `name` (case-insensitive); empty `password_hash` for guest users |
| `matches` | `id`, `state` (JSON scorecard) | Stores current state of the looping `demo` match |
| `balls` | `match_id`, `seq`, `game_no`, `data` (JSON) | `PRIMARY KEY (match_id, seq)` prevents duplicate balls; `seq` never resets |
| `predictions` | `user`, `game`, `innings`, `over`, `band`, `status`, `points` | Unique per user per over; settled inside the ball's DB transaction |
| `chat_messages` | `user`, `text`, `time` | Moderated by rules and optional LLM before broadcast |

Only the last 20 games of balls and predictions are retained to fit free-tier database storage.

## 3. Core Flows

- **Save-before-broadcast:** The simulator saves each ball, updated scorecard, and settled prediction points in a single transaction before announcing it over WebSocket.
- **Zero missed balls:** Each ball has a monotonic `seq`. Clients send `{ type: "join", lastSeq }` on reconnect or gap detection and receive missed balls from the in-memory 600-ball buffer (or a fresh reset if away longer).
- **Graceful AI degradation:** Built-in commentary, keyword-based Q&A, and rule-based chat moderation ensure the match never stalls if the LLM is unavailable or rate-limited.

## 4. Key Trade-offs

| Decision | Benefit | Trade-off |
|---|---|---|
| **WebSocket + REST** | Instant push for live updates; simple, testable REST for actions | Two protocols to maintain and reconnect handling on the client |
| **Single Node.js server** | Free-tier friendly, simple to run and reason about | Horizontal scaling requires separating the simulator and adding Redis pub/sub |
| **PGlite locally, Postgres in prod** | Zero-setup local development with real SQL semantics | Requires a hosted Postgres URL (`DATABASE_URL`) in production |
| **Non-blocking AI** | Balls always arrive on time; AI enhances wickets/sixes asynchronously | Most balls use built-in commentary rather than LLM output |
| **JWT in `localStorage`** | Simple stateless auth for demo | Less resilient to XSS than `httpOnly` cookies |

## 5. Scaling Path (Future)

To support millions of concurrent viewers, run a single Simulator instance writing to Postgres and publishing to **Redis pub/sub**, with multiple stateless WebSocket hub instances behind a load balancer sharing rate limits and recent ball buffers via Redis.
