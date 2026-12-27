// Turns server messages into what the screen shows. A pure function, so it is easy to test.
// Rule: balls are only ever added in order. A gap means "ask the server again", never "skip it".
const KEEP = 600;

export const initialFeed = { match: null, balls: [], lastSeq: 0, needsSync: false, caughtUp: 0, viewers: 0 };

export function feedReducer(feed, message) {
  switch (message.type) {
    case 'sync': {
      if (!message.match) return feed;
      const balls = Array.isArray(message.balls) ? message.balls.filter(Boolean) : [];
      if (message.reset) {
        return { ...feed, match: message.match, balls, lastSeq: message.match.seq, needsSync: false, caughtUp: 0 };
      }
      const missed = balls.filter((b) => b.seq > feed.lastSeq);
      return {
        ...feed, match: message.match, balls: [...feed.balls, ...missed].slice(-KEEP),
        lastSeq: message.match.seq, needsSync: false, caughtUp: missed.length,
      };
    }
    case 'ball': {
      if (!message.ball) return feed;
      if (message.ball.seq <= feed.lastSeq) return feed;                                // seen it already
      if (message.ball.seq > feed.lastSeq + 1) return { ...feed, needsSync: true };     // missed one
      return { ...feed, match: message.match, balls: [...feed.balls, message.ball].slice(-KEEP), lastSeq: message.ball.seq };
    }
    case 'commentary':
      return { ...feed, balls: feed.balls.map((b) => (b.seq === message.seq ? { ...b, text: message.text, ai: true } : b)) };
    case 'viewers':
      return { ...feed, viewers: message.count };
    case 'clearCaughtUp':
      return { ...feed, caughtUp: 0 };
    default:
      return feed;
  }
}
