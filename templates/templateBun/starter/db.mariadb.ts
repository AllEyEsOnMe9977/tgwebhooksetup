// db.ts — MariaDB connection pool using native `Bun.SQL` (zero dependencies).
import { SQL } from 'bun';

const dbHost = Bun.env.DB_HOST || '127.0.0.1';
const dbPort = Number.parseInt(Bun.env.DB_PORT || '3306', 10) || 3306;
const dbName = Bun.env.DB_NAME || '';
const dbUser = Bun.env.DB_USER || '';
const dbPass = Bun.env.DB_PASS || '';

export const db = new SQL({
  adapter: 'mariadb',
  hostname: dbHost,
  port: dbPort,
  username: dbUser,
  password: dbPass,
  database: dbName,
  max: 10,
});

export const sql = db;

try {
  await db`SELECT 1 AS ok`;
  console.log(`[db] mariadb connected (Bun.SQL): ${dbName}`);
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('[db] mariadb connection failed:', msg);
  throw err;
}

export async function closeDb(): Promise<void> {
  await db.close();
}
