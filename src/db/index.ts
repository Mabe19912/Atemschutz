import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function isTransientIdleDisconnect(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const message = typeof e.message === 'string' ? e.message : '';
  if (
    code === 'ECONNRESET' ||
    code === 'EPIPE' ||
    code === 'ETIMEDOUT' ||
    code === '57P01' || // admin_shutdown (e.g. Cloud SQL scale-to-zero)
    code === '57P02' || // crash_shutdown
    code === '57P03' || // cannot_connect_now
    code === '08000' || // connection_exception
    code === '08003' || // connection_does_not_exist
    code === '08006'    // connection_failure
  ) {
    return true;
  }
  return /connection terminated unexpectedly|terminating connection due to administrator command|server closed the connection unexpectedly/i.test(
    message
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 30_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
    });

    global._postgresPool.on('error', (err) => {
      // Cloud SQL closes idle sockets during scale-to-zero; pg.Pool automatically
      // discards the dead idle client and opens a fresh connection on the next query.
      if (isTransientIdleDisconnect(err)) {
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      console.warn('Idle SQL pool client reset:', message);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
export { pool };
