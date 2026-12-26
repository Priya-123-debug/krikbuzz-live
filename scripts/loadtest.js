// Connects many fake fans and measures how long a ball takes to reach each of them.
// Usage: npm run loadtest -- 1000 20 ws://localhost:3000/ws   (fans, seconds, url)
import { WebSocket } from 'ws';

const fans = Number(process.argv[2]) || 500;
const seconds = Number(process.argv[3]) || 20;
const url = process.argv[4] || 'ws://localhost:3000/ws';

const arrivals = new Map(); // seq -> arrival times
let gaps = 0;
let failed = 0;

await Promise.all(Array.from({ length: fans }, () => new Promise((resolve) => {
  const socket = new WebSocket(url);
  let last = 0;
  socket.on('open', () => socket.send(JSON.stringify({ type: 'join' })));
  socket.on('error', () => { failed += 1; resolve(); });
  socket.on('message', (data) => {
    const now = performance.now();
    const message = JSON.parse(data);
    if (message.type === 'sync') { last = message.match.seq; resolve(); }
    if (message.type !== 'ball') return;
    if (message.ball.seq !== last + 1) gaps += 1;
    last = message.ball.seq;
    if (!arrivals.has(last)) arrivals.set(last, []);
    arrivals.get(last).push(now);
  });
})));

console.log(`${fans - failed} fans connected, ${failed} failed. Measuring for ${seconds}s...`);
arrivals.clear();
await new Promise((r) => setTimeout(r, seconds * 1000));

const complete = [...arrivals.values()].filter((times) => times.length === fans - failed);
const spread = complete.map((times) => Math.max(...times) - Math.min(...times));
console.log({
  balls: arrivals.size,
  reachedEveryFan: complete.length,
  gaps,
  slowestFanBehindFirstMs: spread.length ? Math.round(Math.max(...spread)) : null,
});
process.exit(0);
