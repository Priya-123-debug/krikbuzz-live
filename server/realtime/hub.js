// The WebSocket hub: sends every ball to every connected fan.
//
// Fan -> server:  { type: 'join', lastSeq }                on connect, or when a gap is noticed
// Server -> fan:  { type: 'sync', reset, balls, match }    the reply: missed balls + scorecard
//                 { type: 'ball', ball, match }            every new ball
//                 { type: 'commentary', seq, text }        AI text for an earlier ball
//                 { type: 'chat', message }  { type: 'viewers', count }
import { WebSocketServer, WebSocket } from 'ws';

const HEARTBEAT_MS = 30_000;
const MAX_BACKLOG_BYTES = 1_000_000;

export function createHub({ server, simulator, chat, matchId }) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024, perMessageDeflate: false });
  const joined = new Set();

  wss.on('connection', (socket) => {
    socket.isAlive = true;
    socket.on('pong', () => { socket.isAlive = true; });
    socket.on('error', () => socket.terminate());
    socket.on('close', () => joined.delete(socket));
    socket.on('message', (data) => {
      const now = Date.now();
      if (now - (socket.lastJoin ?? 0) < 200) return; // ignore floods
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (message?.type !== 'join') return;
      if ((message.matchId ?? matchId) !== matchId) {
        socket.send(JSON.stringify({ type: 'error', message: 'Match not found' }));
        return;
      }
      socket.lastJoin = now;
      // These two lines run without a pause between them, so no ball can slip in the middle.
      socket.send(JSON.stringify({ type: 'sync', ...simulator.catchUp(message.lastSeq) }));
      joined.add(socket);
    });
  });

  function broadcast(message) {
    const text = JSON.stringify(message); // turn into text once, not once per fan
    for (const socket of joined) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      // A very slow phone is disconnected. It reconnects and catches up using lastSeq.
      if (socket.bufferedAmount > MAX_BACKLOG_BYTES) socket.terminate();
      else socket.send(text);
    }
  }

  simulator.on('ball', ({ ball, view }) => broadcast({ type: 'ball', ball, match: view }));
  simulator.on('commentary', (update) => broadcast({ type: 'commentary', ...update }));
  chat.on('message', (message) => broadcast({ type: 'chat', message }));

  const viewersTimer = setInterval(() => broadcast({ type: 'viewers', count: joined.size }), 5000);
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.isAlive) { socket.terminate(); continue; }
      socket.isAlive = false;
      socket.ping();
    }
  }, HEARTBEAT_MS);

  return {
    countViewers: () => joined.size,
    close() {
      clearInterval(viewersTimer);
      clearInterval(heartbeat);
      for (const socket of wss.clients) socket.close(1001, 'Server restarting');
      wss.close();
    },
  };
}
