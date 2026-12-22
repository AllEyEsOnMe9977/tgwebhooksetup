// cli/lib/db.ts — Idempotent MariaDB provisioning & teardown (for native Bun.SQL).

import { msg, warn } from './ui';
import { ensureAptPackages, have, run, runChecked } from './sys';

function quoteIdent(name: string): string {
  if (!/^[A-Za-z0-9_]+$/.test(name)) {
    throw new Error(`Unsafe SQL identifier: '${name}' (allowed: letters, digits, _)`);
  }
  return `\`${name}\``;
}

function escapeSqlStr(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
}

export async function provisionMariaDb(opts: {
  dbName: string;
  dbUser: string;
  dbPass: string;
}): Promise<void> {
  if (!have('mariadb') && !have('mysql')) {
    await ensureAptPackages(['mariadb-server']);
    await runChecked(['systemctl', 'enable', '--now', 'mariadb']);
  }

  const client = have('mariadb') ? 'mariadb' : 'mysql';
  const ping = await run([client, '-u', 'root', '-e', 'SELECT 1;']);
  if (ping.exitCode !== 0) {
    throw new Error(
      `Cannot connect to MariaDB as root via unix_socket. Fix root access and re-run. (${ping.stderr})`
    );
  }

  const dbIdent = quoteIdent(opts.dbName);
  const userEsc = escapeSqlStr(opts.dbUser);
  const passEsc = escapeSqlStr(opts.dbPass);

  // Create user for BOTH 'localhost' (socket) and '127.0.0.1' (TCP used by Bun.SQL).
  const sql = [
    `CREATE DATABASE IF NOT EXISTS ${dbIdent} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
    `CREATE USER IF NOT EXISTS '${userEsc}'@'localhost' IDENTIFIED BY '${passEsc}';`,
    `CREATE USER IF NOT EXISTS '${userEsc}'@'127.0.0.1' IDENTIFIED BY '${passEsc}';`,
    `GRANT ALL PRIVILEGES ON ${dbIdent}.* TO '${userEsc}'@'localhost';`,
    `GRANT ALL PRIVILEGES ON ${dbIdent}.* TO '${userEsc}'@'127.0.0.1';`,
    `FLUSH PRIVILEGES;`,
  ].join('\n');

  msg(`Provisioning MariaDB database '${opts.dbName}' and user '${opts.dbUser}'`);
  await runChecked([client, '-u', 'root'], { stdin: sql });
  msg('MariaDB database and user ready.');
}

export async function dropMariaDb(opts: { dbName: string; dbUser: string }): Promise<void> {
  const client = have('mariadb') ? 'mariadb' : have('mysql') ? 'mysql' : null;
  if (!client) {
    warn('MariaDB client not found — skipping DB drop.');
    return;
  }

  const dbIdent = quoteIdent(opts.dbName);
  const userEsc = escapeSqlStr(opts.dbUser);
  const sql = [
    `DROP DATABASE IF EXISTS ${dbIdent};`,
    `DROP USER IF EXISTS '${userEsc}'@'localhost';`,
    `DROP USER IF EXISTS '${userEsc}'@'127.0.0.1';`,
    `FLUSH PRIVILEGES;`,
  ].join('\n');

  msg(`Dropping MariaDB database '${opts.dbName}' and user '${opts.dbUser}'`);
  await runChecked([client, '-u', 'root'], { stdin: sql });
  msg(`Dropped MariaDB database '${opts.dbName}' and user '${opts.dbUser}'.`);
}
