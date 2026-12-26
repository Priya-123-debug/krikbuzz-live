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
        const [row] = await db.query(
          `INSERT INTO predictions (user_id, match_id, game_no, innings, over_no, band)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id, game_no, innings, over_no, band, status, points`,
          [userId, simulator.matchId, gameNo, innings, overNo, band]);
        return row;
      } catch (err) {
        if (err.code === UNIQUE_VIOLATION) throw new AppError(409, 'You have already predicted this over');
        throw err;
      }
    },

    mine: (userId) => db.query(
      `SELECT id, game_no, innings, over_no, band, status, points FROM predictions
       WHERE user_id = $1 AND match_id = $2 ORDER BY id DESC LIMIT 20`, [userId, simulator.matchId]),

    leaderboard: () => db.query(
      'SELECT id, name, points FROM users WHERE points > 0 ORDER BY points DESC, id LIMIT 20'),
  };
}

/** Runs inside saveBall's transaction, so points can never be given twice or lost. */
export async function settleOver(query, matchId, ball) {
  const band = bandFor(ball.overSummary.runs);
  await query(
    `WITH settled AS (
       UPDATE predictions
       SET status = CASE WHEN band = $5 THEN 'won' ELSE 'lost' END,
           points = CASE WHEN band = $5 THEN $6::int ELSE 0 END
       WHERE match_id = $1 AND game_no = $2 AND innings = $3 AND over_no = $4 AND status = 'pending'
       RETURNING user_id, points)
     UPDATE users SET points = users.points + settled.points
     FROM settled WHERE users.id = settled.user_id`,
    [matchId, ball.gameNo, ball.innings, ball.overSummary.overNo, band.id, band.points]);
  if (ball.inningsComplete) {
    // The innings ended early: overs that will never be bowled are cancelled.
    await query(
      `UPDATE predictions SET status = 'void'
       WHERE match_id = $1 AND game_no = $2 AND innings = $3 AND status = 'pending'`,
      [matchId, ball.gameNo, ball.innings]);
  }
}
