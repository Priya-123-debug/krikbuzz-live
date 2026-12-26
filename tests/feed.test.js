import test from 'node:test';
import assert from 'node:assert/strict';
import { feedReducer, initialFeed } from '../client/src/lib/feedReducer.js';

const ball = (seq) => ({ type: 'ball', ball: { seq }, match: { seq } });
const start = feedReducer(initialFeed, { type: 'sync', reset: true, balls: [{ seq: 4 }, { seq: 5 }], match: { seq: 5 } });

test('repeated balls are ignored', () => {
  assert.equal(feedReducer(start, ball(5)), start);
});

test('a gap asks for a sync instead of skipping, then fills in order', () => {
  const gap = feedReducer(start, ball(8));
  assert.equal(gap.needsSync, true);
  assert.equal(gap.lastSeq, 5);
  const fixed = feedReducer(gap, { type: 'sync', reset: false, balls: [{ seq: 6 }, { seq: 7 }, { seq: 8 }], match: { seq: 8 } });
  assert.deepEqual(fixed.balls.map((b) => b.seq), [4, 5, 6, 7, 8]);
  assert.equal(fixed.caughtUp, 3);
  assert.equal(fixed.needsSync, false);
});
