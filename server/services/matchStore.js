// Saves and loads the match. The only file that writes to "matches" and "balls".
import { settleOver } from './predictionService.js';

const KEEP_GAMES = 20; // older games are deleted so the free 500 MB database never fills up

export function createMatchStore(db) {
  return {
    async loadState(matchId) {
      const [row] = await db.query('SELECT state FROM matches WHERE id = $1', [matchId]);
      return row?.state ?? null;
    },

    async createMatch(state) {
      await db.query(
        'INSERT INTO matches (id, state) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING',
        [state.matchId, JSON.stringify(state)],
      );
    },

    /** Ball + scorecard + prediction results are saved together, or not at all. */
    async saveBall(state, ball) {
      await db.tx(async (query) => {
        await query('INSERT INTO balls (match_id, seq, game_no, data) VALUES ($1, $2, $3, $4)',
          [state.matchId, ball.seq, ball.gameNo, JSON.stringify(ball)]);
        await query('UPDATE matches SET state = $2, updated_at = now() WHERE id = $1',
          [state.matchId, JSON.stringify(state)]);
        if (ball.overSummary) await settleOver(query, state.matchId, ball);
      });
    },

    async updateCommentary(matchId, seq, text) {
      await db.query(
        `UPDATE balls SET data = data || jsonb_build_object('text', $3::text, 'ai', true)
         WHERE match_id = $1 AND seq = $2`, [matchId, seq, text]);
    },

    /** Balls after a sequence number, oldest first. */
    async ballsAfter(matchId, afterSeq, limit) {
      const rows = await db.query(
        'SELECT data FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq LIMIT $3',
        [matchId, afterSeq, limit]);
      return rows.map((r) => r.data);
    },

    async deleteOldGames(matchId, currentGameNo) {
      await db.query('DELETE FROM balls WHERE match_id = $1 AND game_no < $2', [matchId, currentGameNo - KEEP_GAMES]);
      await db.query('DELETE FROM predictions WHERE match_id = $1 AND game_no < $2', [matchId, currentGameNo - KEEP_GAMES]);
      await db.query(
        `DELETE FROM chat_messages WHERE match_id = $1 AND id <
           (SELECT min(id) FROM (SELECT id FROM chat_messages WHERE match_id = $1 ORDER BY id DESC LIMIT 2000) recent)`,
        [matchId]);
    },
  };
}
