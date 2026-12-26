// One small interface over two databases:
//   production -> a real Postgres server (pg)
//   local/tests -> PGlite, a real Postgres that runs inside Node, nothing to install
// Both return { query(sql, params) -> rows, tx(fn), close() }.
import { mkdir, readFile } from 'node:fs/promises';

export const UNIQUE_VIOLATION = '23505';

const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');

export async function openDatabase({ databaseUrl, databaseCaCert, dataDir }) {
  return databaseUrl ? openPostgres(databaseUrl, databaseCaCert) : openEmbedded(dataDir);
}

async function openPostgres(databaseUrl, caCert) {
  const { default: pg } = await import('pg');
  const url = new URL(databaseUrl);
  const isLocal = ['localhost', '127.0.0.1'].includes(url.hostname);
  url.searchParams.delete('sslmode'); // the ssl option below decides
  const pool = new pg.Pool({
    connectionString: url.toString(),
    max: 5,
    connectionTimeoutMillis: 8000,
    // Always encrypted. Set DATABASE_CA_CERT to also verify the server's certificate.
    ssl: isLocal ? false : caCert ? { ca: caCert } : { rejectUnauthorized: false },
  });
  pool.on('error', (err) => console.error('[db] idle connection error:', err.message));
  await pool.query(schema);

  return {
    query: async (sql, params) => (await pool.query(sql, params)).rows,
    async tx(fn) {
      const client = await pool.connect();
      let failure;
      try {
        await client.query('BEGIN');
        const result = await fn(async (sql, params) => (await client.query(sql, params)).rows);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        failure = err;
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        // Throw away the connection if the failure was a broken connection, not a SQL error.
        client.release(failure && !failure.code?.match(/^\d/) ? failure : undefined);
      }
    },
    close: () => pool.end(),
  };
}

async function openEmbedded(dataDir) {
  const { PGlite } = await import('@electric-sql/pglite');
  if (dataDir) await mkdir(dataDir, { recursive: true });
  const db = await PGlite.create(dataDir || undefined);
  await db.exec(schema);
  return {
    query: async (sql, params) => (await db.query(sql, params)).rows,
    tx: (fn) => db.transaction((t) => fn(async (sql, params) => (await t.query(sql, params)).rows)),
    close: () => db.close(),
  };
}
