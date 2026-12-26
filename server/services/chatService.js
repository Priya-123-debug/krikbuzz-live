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
    const id = await this.db.nextId('chat_messages');
    const created_at = new Date();
    await this.db.chatMessages.insertOne({
      id,
      match_id: this.matchId,
      user_id: user.id,
      text,
      created_at,
    });
    const message = { id, text, created_at, user_id: user.id, name: user.name };
    this.emit('message', message);
    return message;
  }

  /** Latest messages, oldest first. */
  async recent() {
    const rows = await this.db.chatMessages
      .find({ match_id: this.matchId }, { projection: { _id: 0, id: 1, text: 1, created_at: 1, user_id: 1 } })
      .sort({ id: -1 })
      .limit(50)
      .toArray();
    const userIds = [...new Set(rows.map((r) => r.user_id))];
    const users = userIds.length
      ? await this.db.users.find({ id: { $in: userIds } }, { projection: { _id: 0, id: 1, name: 1 } }).toArray()
      : [];
    const nameById = new Map(users.map((u) => [u.id, u.name]));
    return rows.reverse().map((r) => ({ ...r, name: nameById.get(r.user_id) ?? 'Fan' }));
  }
}
