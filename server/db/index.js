// MongoDB database layer using the official MongoDB driver.
// Returns { collections, nextId(name), close() }.
import { MongoClient } from 'mongodb';

export const UNIQUE_VIOLATION = 11000;

export async function openDatabase({ mongodbUri, mongodbDbName = 'krikbuzz' }) {
  if (!mongodbUri) {
    throw new Error('MONGODB_URI is required. Add it to .env (e.g. mongodb://127.0.0.1:27017 or your MongoDB Atlas URI).');
  }
  const client = new MongoClient(mongodbUri, { serverSelectionTimeoutMS: 8000 });
  await client.connect();
  const database = client.db(mongodbDbName);

  const users = database.collection('users');
  const matches = database.collection('matches');
  const balls = database.collection('balls');
  const predictions = database.collection('predictions');
  const chatMessages = database.collection('chat_messages');
  const counters = database.collection('counters');

  await Promise.all([
    users.createIndex({ nameLower: 1 }, { unique: true }),
    users.createIndex({ id: 1 }, { unique: true }),
    users.createIndex({ points: -1, id: 1 }),
    balls.createIndex({ match_id: 1, seq: 1 }, { unique: true }),
    predictions.createIndex({ id: 1 }, { unique: true }),
    predictions.createIndex(
      { user_id: 1, match_id: 1, game_no: 1, innings: 1, over_no: 1 },
      { unique: true },
    ),
    predictions.createIndex({ match_id: 1, game_no: 1, innings: 1, over_no: 1 }),
    chatMessages.createIndex({ match_id: 1, id: -1 }),
  ]);

  async function nextId(name) {
    const doc = await counters.findOneAndUpdate(
      { _id: name },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after' },
    );
    return doc.seq;
  }

  return {
    users,
    matches,
    balls,
    predictions,
    chatMessages,
    nextId,
    close: () => client.close(),
  };
}
