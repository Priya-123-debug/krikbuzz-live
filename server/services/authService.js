// Accounts: name + password, or one-tap guest. Sessions are signed tokens (JWT).
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import jwt from 'jsonwebtoken';
import { AppError } from '../errors.js';
import { UNIQUE_VIOLATION } from '../db/index.js';

const scryptAsync = promisify(scrypt);

async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 32);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

async function passwordMatches(password, stored) {
  const [salt, hash] = stored.split(':').map((part) => Buffer.from(part, 'hex'));
  return timingSafeEqual(hash, await scryptAsync(password, salt, 32));
}

export function createAuthService(db, jwtSecret) {
  const session = (user) => ({
    token: jwt.sign({ sub: String(user.id) }, jwtSecret, { algorithm: 'HS256', expiresIn: '7d' }),
    user: { id: user.id, name: user.name, points: user.points },
  });

  async function createUser(name, passwordHash) {
    try {
      const id = await db.nextId('users');
      const user = {
        id,
        name,
        nameLower: name.toLowerCase(),
        password_hash: passwordHash,
        points: 0,
        created_at: new Date(),
      };
      await db.users.insertOne(user);
      return session(user);
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) throw new AppError(409, 'That name is taken');
      throw err;
    }
  }

  return {
    async register({ name, password }) {
      if (typeof name !== 'string' || !/^[A-Za-z0-9_]{3,20}$/.test(name)) {
        throw new AppError(400, 'Name must be 3 to 20 letters, numbers or underscores');
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 100) {
        throw new AppError(400, 'Password must be 8 to 100 characters');
      }
      return createUser(name, await hashPassword(password));
    },

    async login({ name, password }) {
      if (typeof name !== 'string' || typeof password !== 'string') throw new AppError(400, 'Enter your name and password');
      const user = await db.users.findOne({ nameLower: name.toLowerCase() });
      if (!user?.password_hash || !(await passwordMatches(password.slice(0, 100), user.password_hash))) {
        throw new AppError(401, 'Wrong name or password');
      }
      return session(user);
    },

    guest: () => createUser(`Fan_${randomBytes(4).toString('hex')}`, null),

    /** Returns the user behind a token, or null. */
    async userFromToken(token) {
      try {
        const { sub } = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
        const user = await db.users.findOne(
          { id: Number(sub) },
          { projection: { _id: 0, id: 1, name: 1, points: 1 } },
        );
        return user ?? null;
      } catch (err) {
        if (err instanceof jwt.JsonWebTokenError) return null;
        throw err;
      }
    },
  };
}
