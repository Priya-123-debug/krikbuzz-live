// Runs the real server with an in-memory Postgres. The test bowls each ball itself.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createServer } from '../server/createServer.js';
import { createLlm } from '../server/services/llm.js';
import { Simulator } from '../server/services/simulator.js';
import { createMatchStore } from '../server/services/matchStore.js';

let app;
let base;
let outcome = { type: 'run', runs: 1 };
const llmCalls = [];
const llm = { enabled: true, reply: null, async complete(request) { llmCalls.push(request); return this.reply; } };

before(async () => {
  app = await createServer(
    { port: 0, databaseUrl: '', dataDir: '', jwtSecret: 'test', ballIntervalMs: 1e9 },
    { llm, nextOutcome: () => outcome });
  base = `http://localhost:${app.port}/api`;
});
after(() => app.close());

async function call(path, { body, token } = {}) {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}
const guest = async () => (await call('/auth/guest', { body: {} })).data;

async function fan(lastSeq) {
  const socket = new WebSocket(`ws://localhost:${app.port}/ws`);
  const inbox = [];
  const waiting = [];
  socket.on('message', (d) => {
    const message = JSON.parse(d);
    if (message.type === 'viewers') return;
    waiting.length ? waiting.shift()(message) : inbox.push(message);
  });
  await new Promise((r) => socket.once('open', r));
  socket.send(JSON.stringify({ type: 'join', lastSeq }));
  return { socket, next: () => (inbox.length ? Promise.resolve(inbox.shift()) : new Promise((r) => waiting.push(r))) };
}

test('a fan who drops off gets exactly the missed balls', async () => {
  const one = await fan();
  const { match } = await one.next();
  await app.simulator.tick();
  assert.equal((await one.next()).ball.seq, match.seq + 1);
  one.socket.close();
  await app.simulator.tick();
  await app.simulator.tick();
  const back = await fan(match.seq + 1);
  const sync = await back.next();
  assert.equal(sync.reset, false);
  assert.deepEqual(sync.balls.map((b) => b.seq), [match.seq + 2, match.seq + 3]);
  await app.simulator.tick();
  assert.equal((await back.next()).ball.seq, match.seq + 4);
  back.socket.close();
});

test('an unknown position gets a fresh start', async () => {
  const f = await fan(999_999);
  assert.equal((await f.next()).reset, true);
  f.socket.close();
});

test('accounts: register, duplicate, login, wrong password', async () => {
  const body = { name: 'Test_Fan', password: 'long-enough' };
  const created = await call('/auth/register', { body });
  assert.equal(created.status, 201);
  assert.equal((await call('/auth/register', { body: { ...body, name: 'test_fan' } })).status, 409);
  assert.equal((await call('/auth/login', { body })).status, 200);
  assert.equal((await call('/auth/login', { body: { ...body, password: 'nope-nope' } })).status, 401);
  assert.equal((await call('/auth/me', { token: created.data.token })).data.user.name, 'Test_Fan');
  assert.equal((await call('/auth/me', { token: 'junk' })).status, 401);
});

test('predictions: one per over, not after it starts, paid once', async () => {
  const { token } = await guest();
  const other = await guest();
  const open = app.simulator.view().openOver;
  const path = '/matches/demo/predictions';
  assert.equal((await call(path, { body: { ...open, band: '6-9' } })).status, 401);
  assert.equal((await call(path, { token, body: { ...open, band: '99' } })).status, 400);
  assert.equal((await call(path, { token, body: { ...open, overNo: open.overNo - 1, band: '6-9' } })).status, 409);
  assert.equal((await call(path, { token, body: { ...open, band: '6-9' } })).status, 201);
  assert.equal((await call(path, { token, body: { ...open, band: '0-5' } })).status, 409);
  assert.equal((await call(path, { token: other.token, body: { ...open, band: '0-5' } })).status, 201);
  while (app.simulator.state.innings[0].pastOvers.length <= open.overNo) await app.simulator.tick(); // 6 singles
  const mine = (await call(`${path}/me`, { token })).data;
  assert.equal(mine.predictions[0].status, 'won');
  assert.equal(mine.points, 25);
  assert.equal((await call(`${path}/me`, { token: other.token })).data.predictions[0].status, 'lost');
  assert.equal((await call('/matches/demo/leaderboard')).data.leaders[0].points, 25);
});

test('chat: rules, AI moderation, and working without AI', async () => {
  const { token } = await guest();
  const send = (text) => call('/matches/demo/chat', { token, body: { text } });
  llm.reply = 'ALLOW';
  assert.equal((await send('What a shot!')).status, 201);
  assert.equal((await send('visit www.spam.com')).status, 422);
  llm.reply = 'BLOCK';
  assert.equal((await send('something nasty')).status, 422);
  llm.reply = null;
  assert.equal((await send('Still works')).status, 201);
  assert.deepEqual((await call('/matches/demo/chat')).data.messages.map((m) => m.text), ['What a shot!', 'Still works']);
});

test('ask: uses the scorecard, with a fallback', async () => {
  const { token } = await guest();
  llm.reply = 'They are doing well.';
  const ask = (question) => call('/matches/demo/ask', { token, body: { question } });
  assert.deepEqual((await ask('How are they doing?')).data, { answer: 'They are doing well.', source: 'ai' });
  assert.match(llmCalls.at(-1).system, /"runs":\d+/);
  llm.reply = null;
  const fallback = (await ask('Who is the top scorer?')).data;
  assert.equal(fallback.source, 'scorecard');
  assert.match(fallback.answer, /leads the batting/);
});

test('a failed save is retried with the same ball and never announced early', async () => {
  const { simulator } = app;
  const realSave = simulator.store.saveBall;
  const seq = simulator.state.seq;
  simulator.store.saveBall = async () => { throw new Error('database down (expected in this test)'); };
  await simulator.tick();
  assert.equal(simulator.state.seq, seq);
  const waitingBall = simulator.pending.ball;
  simulator.store.saveBall = realSave;
  await simulator.tick();
  assert.equal(simulator.state.seq, seq + 1);
  assert.equal(simulator.recent.at(-1), waitingBall);
});

test('two servers at once never create a gap or a duplicate, and a restart resumes', async () => {
  const second = new Simulator({ matchId: 'demo', store: createMatchStore(app.db), intervalMs: 1e9 });
  await second.load();
  assert.deepEqual(second.state, app.simulator.state);
  const seen = [];
  second.on('ball', ({ ball }) => seen.push(ball.seq));
  const from = second.state.seq;
  await app.simulator.tick();
  await app.simulator.tick();
  await second.tick(); // number already taken: catches up
  await second.tick(); // now bowls its own
  assert.deepEqual(seen, [from + 1, from + 2, from + 3]);
  await app.simulator.tick(); // and the first server catches up too
  assert.equal(app.simulator.state.seq, from + 3);
});

test('bad input gets clear errors', async () => {
  assert.equal((await call('/matches/nope')).status, 404);
  assert.equal((await call('/nope')).status, 404);
  assert.equal((await call('/matches/demo/balls?limit=abc&afterSeq=-1')).status, 200);
  const res = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(res.status, 400);
});

test('the LLM client respects its daily limit and never throws', async () => {
  let calls = 0;
  const client = createLlm({ apiKey: 'k', baseUrl: 'http://x', model: 'm', dailyLimit: 2, perMinuteLimit: 99 },
    async () => { calls += 1; throw new Error('expected in this test'); });
  for (let i = 0; i < 4; i += 1) assert.equal(await client.complete({ system: '', user: '' }), null);
  assert.equal(calls, 2);
});
