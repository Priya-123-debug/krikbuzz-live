import { EventEmitter } from 'node:events';
import { AppError } from '../errors.js';
import { moderate } from './moderation.js';

export class ChatService extends EventEmitter {
  constructor({ db, llm, matchId }) {
    super();
    Object.assign(this, { db, llm, matchId });
  }

  async send(user, rawText) {
    const text = typeof rawText === 'string' ? rawText.trim() : '';
    if (!text || text.length > 200) throw new AppError(400, 'Messages must be 1 to 200 characters');
    const reason = await moderate(text, this.llm);
    if (reason) throw new AppError(422, reason);
    const [row] = await this.db.query(
      'INSERT INTO chat_messages (match_id, user_id, text) VALUES ($1, $2, $3) RETURNING id, text, created_at',
      [this.matchId, user.id, text]);
    const message = { ...row, user_id: user.id, name: user.name };
    this.emit('message', message);
    return message;
  }

  /** Latest messages, oldest first. */
  async recent() {
    const rows = await this.db.query(
      `SELECT c.id, c.text, c.created_at, c.user_id, u.name
       FROM chat_messages c JOIN users u ON u.id = c.user_id
       WHERE c.match_id = $1 ORDER BY c.id DESC LIMIT 50`, [this.matchId]);
    return rows.reverse();
  }
}
