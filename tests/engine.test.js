import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBall, newGame, openOver, toView } from '../server/engine/matchEngine.js';
import { randomOutcome } from '../server/engine/ballGenerator.js';

const run = (runs) => ({ type: 'run', runs });
const wicket = { type: 'wicket', how: 'bowled' };
const play = (state, outcomes) => outcomes.reduce((s, o) => applyBall(s, o).state, state);
const times = (n, o) => Array(n).fill(o);

test('odd runs swap the strike, and so does the end of an over', () => {
  assert.equal(play(newGame('m', 1), [run(1)]).innings[0].striker, 1);
  assert.equal(play(newGame('m', 1), times(6, run(0))).innings[0].striker, 1);
  assert.equal(play(newGame('m', 1), [...times(5, run(0)), run(1)]).innings[0].striker, 0);
});

test('wides add a run but not a ball', () => {
  const inn = play(newGame('m', 1), [{ type: 'wide' }, run(4)]).innings[0];
  assert.deepEqual([inn.runs, inn.balls, inn.extras], [5, 1, 1]);
});

test('ten wickets end the innings and set the target', () => {
  const state = play(newGame('m', 1), [run(6), ...times(10, wicket)]);
  assert.equal(state.innings[0].complete, true);
  assert.equal(state.target, 7);
});

test('the chase stops when the target is passed', () => {
  const state = play(newGame('m', 1), [run(6), ...times(10, wicket), run(6), run(1)]);
  assert.equal(state.status, 'completed');
  assert.equal(state.result, 'Chennai Chargers won by 10 wickets');
});

test('equal scores are a tie', () => {
  assert.equal(play(newGame('m', 1), [run(6), ...times(10, wicket), run(6), ...times(10, wicket)]).result, 'Match tied');
});

test('the over in progress can never be predicted', () => {
  const start = newGame('m', 1);
  assert.deepEqual(openOver(start), { gameNo: 1, innings: 1, overNo: 0 });
  assert.deepEqual(openOver(play(start, [{ type: 'wide' }])), { gameNo: 1, innings: 1, overNo: 1 });
  assert.deepEqual(openOver(play(start, times(55, run(0)))), { gameNo: 1, innings: 2, overNo: 0 });
});

test('300 random matches always add up', () => {
  for (let game = 1; game <= 300; game += 1) {
    let state = newGame('m', game);
    while (state.status === 'live') {
      const next = applyBall(state, randomOutcome());
      assert.equal(next.ball.seq, state.seq + 1);
      state = next.state;
    }
    for (const inn of toView(state).innings) {
      assert.equal(inn.batters.reduce((n, b) => n + b.runs, 0) + inn.extras, inn.runs);
      assert.equal(inn.bowlers.reduce((n, b) => n + b.runs, 0), inn.runs);
      assert.equal(inn.pastOvers.reduce((n, r) => n + r, 0), inn.runs);
      assert.ok(inn.wickets <= 10);
    }
  }
});
