// The heartbeat of the app: bowls one ball every interval, forever.
// For each ball: work it out -> save it -> tell everyone. Never announce an unsaved ball.
import { EventEmitter } from 'node:events';
import { applyBall, newGame, toView } from '../engine/matchEngine.js';
import { randomOutcome } from '../engine/ballGenerator.js';
import { describeBall } from '../engine/commentary.js';
import { UNIQUE_VIOLATION } from '../db/index.js';

const BUFFER_SIZE = 600; // about 25 minutes of balls kept in memory for quick catch-up

export class Simulator extends EventEmitter {
  constructor({ matchId, store, intervalMs, nextOutcome = randomOutcome }) {
    super();
    Object.assign(this, { matchId, store, intervalMs, nextOutcome });
    this.state = null;
    this.recent = [];     // latest balls, oldest first
    this.pending = null;  // a ball that has been worked out but not saved yet
    this.busy = false;
    this.lastBallAt = 0;
  }

  async start() {
    await this.load();
    this.timer = setInterval(() => this.tick(), this.intervalMs);
    await this.tick();
  }

  stop() {
    clearInterval(this.timer);
  }

  /** Continue from the database, so a server restart resumes in the middle of an over. */
  async load() {
    let state = await this.store.loadState(this.matchId);
    if (!state) {
      await this.store.createMatch(newGame(this.matchId, 1));
      state = await this.store.loadState(this.matchId);
    }
    this.recent = await this.store.ballsAfter(this.matchId, state.seq - BUFFER_SIZE, BUFFER_SIZE);
    this.state = state;
  }

  async tick() {
    if (this.busy) return; // the previous save is still running
    this.busy = true;
    try {
      this.pending ??= this.prepareBall();
      const { state, ball } = this.pending;
      await this.store.saveBall(state, ball);
      this.pending = null;
      this.publish(state, ball);
      if (ball.matchComplete) await this.store.deleteOldGames(this.matchId, ball.gameNo);
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) await this.followDatabase().catch(logError);
      else logError(err); // keep "pending": the same ball is retried on the next tick
    } finally {
      this.busy = false;
    }
  }

  prepareBall() {
    const current = this.state.status === 'completed'
      ? newGame(this.matchId, this.state.gameNo + 1, this.state.seq)
      : this.state;
    const next = applyBall(current, this.nextOutcome());
    next.ball.text = describeBall(next.ball);
    return next;
  }

  publish(state, ball) {
    this.state = state;
    this.recent.push(ball);
    if (this.recent.length > BUFFER_SIZE) this.recent.shift();
    this.lastBallAt = Date.now();
    this.emit('ball', { ball, view: toView(state) });
  }

  /**
   * This ball number is already saved: either our earlier save worked but the reply was lost,
   * or a second server is running during a deploy. The database is right, so catch up with it.
   */
  async followDatabase() {
    this.pending = null;
    const state = await this.store.loadState(this.matchId);
    const missed = await this.store.ballsAfter(this.matchId, this.state.seq, BUFFER_SIZE);
    for (const ball of missed.filter((b) => b.seq <= state.seq)) this.publish(state, ball);
  }

  view() {
    return toView(this.state);
  }

  /** What a fan needs after reconnecting: only the missed balls, or a fresh start if too far behind. */
  catchUp(lastSeq) {
    const oldest = this.recent[0]?.seq ?? this.state.seq + 1;
    const canResume = Number.isInteger(lastSeq) && lastSeq > 0
      && lastSeq >= oldest - 1 && lastSeq <= this.state.seq;
    return {
      reset: !canResume,
      balls: canResume ? this.recent.filter((b) => b.seq > lastSeq) : this.recent.slice(-60),
      match: this.view(),
    };
  }

  async improveCommentary(seq, text) {
    const ball = this.recent.find((b) => b.seq === seq);
    if (ball) Object.assign(ball, { text, ai: true });
    this.emit('commentary', { seq, text });
    await this.store.updateCommentary(this.matchId, seq, text);
  }
}

const logError = (err) => console.error('[simulator]', err.message);
