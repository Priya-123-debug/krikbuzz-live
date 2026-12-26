# Run it for free

## Part A: on your laptop (no accounts needed)

Install Node 22 or newer from nodejs.org, then, inside the `krikbuzz-live` folder:

```bash
npm install
npm run build
npm start
```

Open http://localhost:3000. The database is built in and saved in the `.data` folder.

**Turn on AI (optional, free):** create a key at console.groq.com, run `cp .env.example .env`,
put the key after `LLM_API_KEY=` in `.env`, and start again. The terminal should say `AI: openai/gpt-oss-20b`.
If Groq has retired that model, choose a current one from its site and set `LLM_MODEL`.

## Part B: on the internet

| Service | Job |
|---|---|
| GitHub | holds the code |
| Supabase | Postgres database |
| Groq | AI |
| Render | runs the server and website |
| UptimeRobot | keeps the server awake |

**1. GitHub.** Create an empty repository named `krikbuzz-live` on github.com (no README). Then:

```bash
git config user.email "YOUR_GITHUB_NO_REPLY_EMAIL"   # GitHub > Settings > Emails. Keeps your real email private
git add .
git commit -m "Krikbuzz Live"
git remote add origin https://github.com/YOUR_USERNAME/krikbuzz-live.git
git push -u origin main
```

**2. Supabase** (supabase.com). Create a project in a region near Singapore and save the database password.
Click **Connect**, choose **Session pooler** and copy the URL. Replace the password placeholder with yours.
Do not use the "direct" URL: it needs IPv6, which Render does not offer. If the password contains symbols such
as `@` or `#`, URL-encode them. The tables are created automatically when the app starts.

**3. Groq** (console.groq.com). Create an API key.

**4. Render** (render.com). Choose **New > Blueprint** and pick your repository. It reads `render.yaml` and asks for:

- `DATABASE_URL`: the Supabase URL
- `LLM_API_KEY`: the Groq key

**5. Check it.** Open `https://YOUR_APP.onrender.com/api/health`. You want `"ok":true` and `"ai":true`.

**6. Keep it awake.** Render's free server sleeps after 15 minutes without visitors, and the match stops with it.
In UptimeRobot, add an HTTP monitor for the `/api/health` address, every 5 minutes.

## If something goes wrong

| You see | Fix |
|---|---|
| `DATABASE_URL is required` | Add it in Render > your service > Environment |
| `ENOTFOUND`, `ENETUNREACH` or a timeout | You used the direct URL. Use the session pooler URL |
| `password authentication failed` | Wrong password, or symbols in it are not URL-encoded |
| `"ai":false` | `LLM_API_KEY` is missing |
| `[llm] using fallback: HTTP 401` or `429` in the logs | 401: wrong key. 429: free limit reached, the app carries on without AI |
| First visit takes about a minute | The server was asleep. Do step 6 |

Render's free plan has 750 hours a month, enough for one server running all month, so do not run a second one.
Never commit `.env` or share keys in chat or screenshots.
