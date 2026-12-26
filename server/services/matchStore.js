// Saves and loads the match. The only file that writes to "matches" and "balls".
import { settleOver } from './predictionService.js';

const KEEP_GAMES = 20; // older games are deleted so the free database never fills up

export function createMatchStore(db) {
  return {
    async loadState(matchId) {
      const row = await db.matches.findOne({ _id: matchId }, { projection: { state: 1 } });
      return row?.state ?? null;
    },

    async createMatch(state) {
      await db.matches.updateOne(
        { _id: state.matchId },
        { $setOnInsert: { state, updated_at: new Date() } },
        { upsert: true },
      );
    },

    /** Saves ball, scorecard, and settles any completed over. */
    async saveBall(state, ball) {
      await db.balls.insertOne({
        match_id: state.matchId,
        seq: ball.seq,
        game_no: ball.gameNo,
        data: ball,
      });
      await db.matches.updateOne(
        { _id: state.matchId },
        { $set: { state, updated_at: new Date() } },
      );
      if (ball.overSummary) await settleOver(db, state.matchId, ball);
    },

    async updateCommentary(matchId, seq, text) {
      await db.balls.updateOne(
        { match_id: matchId, seq },
        { $set: { 'data.text': text, 'data.ai': true } },
      );
    },

    /** Balls after a sequence number, oldest first. */
    async ballsAfter(matchId, afterSeq, limit) {
      const rows = await db.balls
        .find({ match_id: matchId, seq: { $gt: afterSeq } })
        .sort({ seq: 1 })
        .limit(limit)
        .project({ _id: 0, data: 1 })
        .toArray();
      return rows.map((r) => r.data);
    },

    async deleteOldGames(matchId, currentGameNo) {
      const cutoff = currentGameNo - KEEP_GAMES;
      await db.balls.deleteMany({ match_id: matchId, game_no: { $lt: cutoff } });
      await db.predictions.deleteMany({ match_id: matchId, game_no: { $lt: cutoff } });
      const recent = await db.chatMessages
        .find({ match_id: matchId })
        .sort({ id: -1 })
        .skip(2000)
        .limit(1)
        .project({ id: 1 })
        .toArray();
      if (recent.length > 0) {
        await db.chatMessages.deleteMany({ match_id: matchId, id: { $lte: recent[0].id } });
      }
    },
  };
}
