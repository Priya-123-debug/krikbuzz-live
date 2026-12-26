# Low Level Design (LLD)

LLD answers: **what is inside each part?** Read [HLD.md](HLD.md) first.

## 1. Folders

```
server/
  index.js               starts the app
  createServer.js        builds every part and connects them   <- START READING HERE
  config.js              all environment variables
  db/                    schema.sql and the database connection
  engine/                cricket rules. Pure functions, no database or network
    matchEngine.js         applyBall(state, outcome) -> { state, ball }
    ballGenerator.js       picks a random outcome
    commentary.js          built-in commentary
  services/              what the app can do
    simulator.js           bowls, saves and announces balls
    matchStore.js          SQL for matches and balls
    predictionService.js   predictions and points
    chatService.js, moderation.js, askService.js, authService.js
    llm.js, aiCommentator.js
  realtime/hub.js        WebSocket connections
  http/                  Express app, routes, rate limits, error handling
client/src/
  hooks/useMatchFeed.js  WebSocket, reconnect, catch-up
  lib/feedReducer.js     server message -> new screen state
  components/            one file per tab
tests/                   engine, client feed, and the whole server
```

**Layer rule:** routes call services, services call the engine and database. The engine calls nobody.

## 2. Database

```
users 1 ----- many predictions      matches 1 ----- many balls
users 1 ----- many chat_messages
```

| Table | Important columns | Rule enforced by the database |
|---|---|---|
| users | name, password_hash (empty for guests), points | name is unique, ignoring case |
| matches | id (`demo`), state (JSON scorecard) | |
| balls | match_id, seq, game_no, data (JSON) | PRIMARY KEY (match_id, seq): no duplicate ball |
| predictions | user, game, innings, over, band, status, points | UNIQUE per user per over |
| chat_messages | user, text, time | |

`demo` loops forever, so `game_no` says which match in the loop, while `seq` never resets.
Only the last 20 games of balls and predictions are kept, to stay inside the free storage.

## 3. The engine

```js
applyBall(oldState, { type: 'run', runs: 4 })  // -> { state: newState, ball }
```

It never changes `oldState`. Same input, same output, so tests can play whole matches in milliseconds.
In order, it: starts the chase if needed, adds runs, handles a wicket or strike change, checks whether the
over, innings or match ended, then builds the ball record.

## 4. The simulator (`tick`, every 2.5s)

```
busy with the last save?  -> skip
no ball waiting?          -> prepare one
save ball + scorecard + prediction results in one transaction
   ok               -> announce it
   duplicate seq    -> another server saved it: load from the database and catch up
   any other error  -> keep the ball, retry on the next tick
```

## 5. WebSocket messages (`/ws`)

| Direction | Message | When |
|---|---|---|
| fan to server | `{type:"join", lastSeq}` | on connect, or when a gap is seen |
| server to fan | `{type:"sync", reset, balls, match}` | reply to join. `reset:true` means start fresh |
| server to fan | `{type:"ball", ball, match}` | every ball |
| server to fan | `{type:"commentary", seq, text}` | AI text for an earlier ball |
| server to fan | `{type:"chat", message}`, `{type:"viewers", count}` | |

What the client does with a new ball, when its last one is `L`:

```
seq <= L      -> ignore (duplicate)
seq == L + 1  -> show it
seq >  L + 1  -> a gap: do not show it, send "join" with L again
```

**Why no ball slips through while joining:** the hub sends the missed balls and adds the fan to the live list
in the same step. JavaScript runs that without a pause, so no ball can happen in the middle.
The server keeps 600 balls (25 minutes) in memory. A fan away for longer gets a fresh start.

## 6. REST API

Signed-in routes need the header `Authorization: Bearer <token>`. Errors look like `{ "error": "message" }`.

| Method and path | Sign in | Body |
|---|---|---|
| GET `/api/health` | | |
| POST `/api/auth/register`, `/api/auth/login` | | `{name, password}` |
| POST `/api/auth/guest` | | |
| GET `/api/auth/me` | yes | |
| GET `/api/matches`, `/api/matches/demo` | | |
| GET `/api/matches/demo/balls?afterSeq=&limit=` | | |
| GET `/api/matches/demo/predictions/options` | | |
| POST `/api/matches/demo/predictions` | yes | `{gameNo, innings, overNo, band}` |
| GET `/api/matches/demo/predictions/me` | yes | |
| GET `/api/matches/demo/leaderboard` | | |
| GET, POST `/api/matches/demo/chat` | POST only | `{text}` |
| POST `/api/matches/demo/ask` | yes | `{question}` |

## 7. Predictions

`openOver(state)` returns the next over that has not started. The server checks it, so a changed phone clock
or edited request cannot predict an over in progress. Points are about 10 / probability:

| Runs | Chance | Points |
|---|---|---|
| 0-5 | 25% | 40 |
| 6-9 | 36% | 25 |
| 10-14 | 29% | 35 |
| 15+ | 10% | 100 |

If an innings ends early, predictions on overs that never happen become `void`.

## 8. AI

| Use | What the LLM gets | If there is no answer |
|---|---|---|
| Commentary (wickets, sixes) | facts of that ball | built-in line stays |
| Ask the match | the real scorecard + last 12 balls | keyword answers from the scorecard |
| Moderation | the message | the word, link and spam rules still apply |

`llm.js` counts calls per minute and per day. Commentary may use only 40% of the budget, and runs only when
someone is watching, so fans' questions are not starved.

## 9. Security

- Passwords are hashed with scrypt and a random salt. Tokens expire after 7 days.
- All SQL uses parameters (`$1`), so input cannot become SQL. React escapes all text, including AI text.
- Rate limits on sign in, predictions, chat and ask.
- Chat and questions reach the LLM marked as untrusted, and the LLM cannot change any data.
- Known limit: the token is in localStorage, so a script injection could read it. A Content-Security-Policy
  reduces that risk. An httpOnly cookie would be the stronger choice.

## 10. Questions you may be asked

1. **Why WebSocket and not polling?** One push per ball, instead of every phone asking every second.
2. **How do you guarantee no missed ball?** Sequence numbers, gap detection, and catch-up from `lastSeq`.
3. **What stops points being given twice?** Settling is in the ball's transaction and only touches `pending` rows.
4. **What if the server crashes mid-over?** State is saved with every ball, so it continues from there.
5. **How would you scale it?** Redis pub/sub with many hub servers. See HLD section 6.
