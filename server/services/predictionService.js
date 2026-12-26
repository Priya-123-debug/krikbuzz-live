// "How many runs will the next over go for?" Points are roughly 10 / probability (measured over 3,000
// simulated matches), so every option is an equally fair bet and rarer answers earn more.
import { AppError } from '../errors.js';
import { UNIQUE_VIOLATION } from '../db/index.js';

export const BANDS = [
  { id: '0-5', min: 0, max: 5, points: 40 },
  { id: '6-9', min: 6, max: 9, points: 25 },
  { id: '10-14', min: 10, max: 14, points: 35 },
  { id: '15+', min: 15, max: Infinity, points: 100 },
];
export const bandFor = (runs) => BANDS.find((b) => runs >= b.min && runs <= b.max);

export function createPredictionService(db, simulator) {
  return {
    async predict(userId, { gameNo, innings, overNo, band }) {
      if (!BANDS.some((b) => b.id === band)) throw new AppError(400, 'Pick one of the listed run ranges');
      // The server decides which over is open, so nobody can predict an over that has started.
      const open = simulator.view().openOver;
      if (gameNo !== open.gameNo || innings !== open.innings || overNo !== open.overNo) {
        throw new AppError(409, 'That over has already started. Try the next one.');
      }
      try {
        const id = await db.nextId('predictions');
        const doc = {
          id,
          user_id: userId,
          match_id: simulator.matchId,
          game_no: gameNo,
          innings,
          over_no: overNo,
          band,
          status: 'pending',
          points: 0,
          created_at: new Date(),
        };
        await db.predictions.insertOne(doc);
        return { id, game_no: gameNo, innings, over_no: overNo, band, status: 'pending', points: 0 };
      } catch (err) {
        if (err.code === UNIQUE_VIOLATION) throw new AppError(409, 'You have already predicted this over');
        throw err;
      }
    },

    mine: (userId) => db.predictions
      .find(
        { user_id: userId, match_id: simulator.matchId },
        { projection: { _id: 0, id: 1, game_no: 1, innings: 1, over_no: 1, band: 1, status: 1, points: 1 } },
      )
      .sort({ id: -1 })
      .limit(20)
      .toArray(),

    leaderboard: () => db.users
      .find({ points: { $gt: 0 } }, { projection: { _id: 0, id: 1, name: 1, points: 1 } })
      .sort({ points: -1, id: 1 })
      .limit(20)
      .toArray(),
  };
}

/** Settles pending predictions for a completed over and awards user points. */
export async function settleOver(db, matchId, ball) {
  const band = bandFor(ball.overSummary.runs);
  const filter = {
    match_id: matchId,
    game_no: ball.gameNo,
    innings: ball.innings,
    over_no: ball.overSummary.overNo,
    status: 'pending',
  };
  const pending = await db.predictions.find(filter).toArray();
  for (const p of pending) {
    const won = p.band === band.id;
    const points = won ? band.points : 0;
    const res = await db.predictions.updateOne(
      { _id: p._id, status: 'pending' },
      { $set: { status: won ? 'won' : 'lost', points } },
    );
    if (res.modifiedCount === 1 && won) {
      await db.users.updateOne({ id: p.user_id }, { $inc: { points } });
    }
  }
  if (ball.inningsComplete) {
    // The innings ended early: overs that will never be bowled are cancelled.
    await db.predictions.updateMany(
      { match_id: matchId, game_no: ball.gameNo, innings: ball.innings, status: 'pending' },
      { $set: { status: 'void' } },
    );
  }
}
