import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const sqlHost = process.env['SQL_HOST'];
    const parsedPort = process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : undefined;
    const isUnixSocket = Boolean(sqlHost && sqlHost.startsWith('/'));

    global._postgresPool = new Pool({
      host: sqlHost,
      port: !isUnixSocket && parsedPort && !Number.isNaN(parsedPort) ? parsedPort : undefined,
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      allowExitOnIdle: true,
    });

    global._postgresPool.on('error', (err: Error & { code?: string }) => {
      const msg = err?.message || '';
      const code = err?.code || '';
      const isExpectedIdleDrop =
        msg.includes('Connection terminated unexpectedly') ||
        msg.includes('terminating connection') ||
        code === 'ECONNRESET' ||
        code === 'EPIPE' ||
        code === '57P01' ||
        code === '57P02' ||
        code === '57P03';

      if (isExpectedIdleDrop) {
        // Cloud SQL scale-to-zero / proxy closed an idle socket; pg.Pool automatically recycles it lazily.
        console.info('Idle SQL connection recycled by server; next query will open a fresh client.');
        return;
      }
      console.warn('Idle SQL pool client warning:', msg);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
