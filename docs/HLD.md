# High Level Design (HLD)

This page explains the big parts of Krikbuzz Live and how they work together. No code knowledge is needed.
For what is inside each part, read [LLD.md](LLD.md) next.

## 1. The app in one minute

Krikbuzz Live shows a cricket match ball by ball. Fans open it on their phone and can:

- watch the score change live
- guess how many runs the next over will bring, and win points
- chat with other fans
- ask questions such as "who is the top scorer?"

The match is not real. Our server "bowls" a new ball every 2.5 seconds and never stops, so there is always
something to watch.

**The three hard problems, and our answers:**

| Problem | Our answer |
|---|---|
| Every fan must see a ball in under a second | The server sends the ball to every phone by itself. Nobody has to refresh. |
| A fan who loses network must not miss a ball | Every ball has a number. The phone says "my last ball was 41" and gets 42 onwards. |
| The match must go on even if the AI fails | Every AI feature has a simple backup that needs no AI. |

## 2. The big parts

```
        FAN'S PHONE (React)
        |                      ^
        | REST: "do this"      | WebSocket: "this just happened"
        v                      |
 +-------------------------------------------------+
 |            ONE NODE.JS SERVER (Render)          |
 |                                                 |
 |   REST API                   WebSocket hub      |
 |        |                          ^             |
 |        v                          | "new ball"  |
 |   Services  <------------->  Ball simulator     |
 +--------|--------------------------|-------------+
          v                          v
   LLM API (Groq)            Postgres (Supabase)
```

Think of a cricket stadium:

| Part | In the stadium | What it does |
|---|---|---|
| Ball simulator | The game on the field | Bowls a ball every 2.5 seconds |
| Postgres (database) | The scorer's book | Remembers users, balls, predictions and chat |
| WebSocket hub | The loudspeaker | Tells every fan about each ball |
| REST API | The help desk | One fan asks for one thing and gets one answer |
| Services | The staff behind the desk | Do the work: sign in, predictions, chat, questions |
| LLM (AI) | The guest commentator | Adds livelier commentary, answers questions, checks chat |

**Why two ways to talk to the server?**

- **REST** is like asking a question: the phone asks, the server answers, done. We use it for actions such as
  signing in, predicting, or sending a chat message.
- **WebSocket** is like a phone call that stays open: the server can speak at any moment. We use it for live updates.

## 3. What happens when...

### ...a new ball is bowled

1. The simulator works out what happened, for example "4 runs".
2. It saves the ball in the database.
3. It tells the hub.
4. The hub sends the ball to every fan.

**Why save first?** If the server crashed after telling fans but before saving, they would have seen a ball that
then disappears.

### ...a fan loses network

1. The fan has seen ball 41, then the network drops.
2. Balls 42, 43 and 44 are bowled.
3. The network returns. The phone reconnects by itself and says "my last ball was 41".
4. The server sends 42, 43 and 44, with the latest scorecard.

The server keeps the last 600 balls (about 25 minutes) ready for this. A fan who was away longer gets a fresh
start with the current score.

### ...a fan makes a prediction

1. The fan picks "6-9 runs in over 5".
2. The server checks that over 5 has not started. If it has, the answer is no.
3. The prediction is saved as "pending".
4. When over 5 ends, the server saves the last ball, the result and the points **together**. Either all of them
   are saved or none, so points are never lost or given twice.

### ...a fan sends a chat message

1. The server checks it for bad words, links and spam. Then the AI checks it too, if available.
2. If it is fine, it is saved, and the hub sends it to every fan.

## 4. Why we chose this

| We chose | Because | The downside |
|---|---|---|
| WebSocket for live updates | It is instant. Otherwise every phone would keep asking "anything new?" | We must handle reconnecting ourselves |
| REST for actions | Simple to test, protect and limit | Two ways to talk to the server |
| Postgres | It can save several things together, and it enforces rules such as "one prediction per over" | None that matters at this size |
| One server for everything | Free, and simple to run and explain | It can only grow so far (see section 6) |
| AI never holds up a ball | AI can take seconds. Built-in text shows at once, and AI text replaces it later for wickets and sixes | Most balls use built-in text |
| Supabase, not Neon | A ball every 2.5 seconds keeps the database awake all day, which would use up Neon's free hours | None that matters at this size |

## 5. When something breaks

| What breaks | What the fan sees | What the server does |
|---|---|---|
| The server restarts | A short pause, then the match continues | Loads the saved score and carries on, even mid-over |
| The database is down | No new balls until it is back | Keeps trying to save the same ball. Never shows an unsaved one |
| The AI is down or its free limit is used up | Simpler commentary and answers | Uses the built-in backups. Chat is still checked by the word, link and spam rules |
| One phone is too slow | A quick reconnect | Disconnects it, then sends the missed balls when it returns |
| Two servers run at once during an update | Nothing unusual | The database refuses a repeated ball number, and the server that was late catches up |

## 6. Growing to millions of fans (not built)

One server is right for this project, but it cannot hold millions of open connections. The next step is to have
one simulator and many hub servers:

```
 Simulator (only 1) -> Postgres
      |
      v
    Redis  -> Hub server 1 -> 50,000 fans
           -> Hub server 2 -> 50,000 fans
           -> Hub server N ...
```

In the stadium, this means one game but many loudspeakers. **Redis** is the wire that carries each ball to all of them.

What would change:

1. The simulator runs on its own, so there is always exactly one.
2. Each hub server listens to Redis and sends balls to its own fans.
3. A load balancer in front shares the fans between the hub servers.
4. Rate limits and the list of recent balls move to Redis, so all servers share them.
5. Scorecards and missed balls are served from a CDN (copies kept close to fans), to take load off the servers.

## 7. Words used here

| Word | Meaning |
|---|---|
| REST API | The phone sends a request, the server sends one reply |
| WebSocket | A connection that stays open, so the server can send updates at any time |
| Hub | The part of our server that holds all the WebSocket connections |
| LLM | The AI model that writes and understands text. We use one hosted by Groq |
| Rate limit | A cap on how often one fan can do something |
| Redis | A very fast shared memory that many servers can use together |
