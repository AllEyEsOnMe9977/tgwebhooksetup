// db.ts — SQLite connection helper using native `bun:sqlite` (zero dependencies).
import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const DB_FILE = Bun.env.DB_FILE || './data/bot.sqlite3';
mkdirSync(dirname(DB_FILE), { recursive: true });

export const db = new Database(DB_FILE, { create: true });
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

console.log(`[db] sqlite connected (bun:sqlite): ${DB_FILE}`);

export function closeDb(): void {
  db.close();
}
