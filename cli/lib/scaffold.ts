// cli/lib/scaffold.ts — Scaffolds a zero-dependency Bun 1.5 Telegram bot (+ optional Mini App) project.

import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { msg } from './ui';
import { ensureSystemUser, runChecked } from './sys';

export interface ScaffoldConfig {
  repoRoot: string;
  bunBin: string;
  project: string;
  projectDir: string;
  botMode: 'webhook' | 'polling';
  botToken: string;
  secretToken: string;
  ownerChatIds: string;
  webhookDomain: string;
  webhookPath: string;
  port: number | null;
  miniappEnabled: boolean;
  miniappPath: string;
  miniappTitle: string;
  miniappSetMenuButton: boolean;
  dbType: 'none' | 'sqlite' | 'mariadb';
  dbName: string;
  dbUser: string;
  dbPass: string;
}

export function buildEnvContent(cfg: ScaffoldConfig): string {
  const lines = [
    '# --- Bot configuration ---',
    `BOT_MODE=${cfg.botMode}`,
    `TELEGRAM_BOT_TOKEN=${cfg.botToken}`,
    `TELEGRAM_SECRET=${cfg.secretToken}`,
    `BOT_OWNER_CHAT_IDS=${cfg.ownerChatIds}`,
    '# Set to 1 for verbose Bot API request/response logs',
    'DEBUG_TG_API=0',
    '',
    '# --- Webhook / HTTP server (unused in polling mode) ---',
    `WEBHOOK_DOMAIN=${cfg.webhookDomain}`,
    `WEBHOOK_PATH=${cfg.webhookPath}`,
    `PORT=${cfg.port ?? ''}`,
    '',
    '# --- Telegram Mini App ---',
    `MINIAPP_ENABLED=${cfg.miniappEnabled ? '1' : '0'}`,
    `MINIAPP_PATH=${cfg.miniappEnabled ? cfg.miniappPath : ''}`,
    `MINIAPP_TITLE=${cfg.miniappTitle}`,
    `MINIAPP_SET_MENU_BUTTON=${cfg.miniappSetMenuButton ? '1' : '0'}`,
    '',
    '# --- Database ---',
    `DB_TYPE=${cfg.dbType}`,
  ];

  if (cfg.dbType === 'sqlite') {
    lines.push(`DB_FILE=./data/${cfg.project}.sqlite3`);
  } else if (cfg.dbType === 'mariadb') {
    lines.push(
      'DB_HOST=127.0.0.1',
      'DB_PORT=3306',
      `DB_NAME=${cfg.dbName}`,
      `DB_USER=${cfg.dbUser}`,
      `DB_PASS=${cfg.dbPass}`
    );
  }

  return `${lines.join('\n')}\n`;
}

export function parseEnvFile(filePath: string): Record<string, string> {
  if (!existsSync(filePath)) return {};
  const out: Record<string, string> = {};
  for (const rawLine of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return out;
}

function stripSection(source: string, tag: string): string {
  const re = new RegExp(`^[ \\t]*// \\{\\{${tag}_START\\}\\}\\r?\\n[\\s\\S]*?^[ \\t]*// \\{\\{${tag}_END\\}\\}\\r?\\n?`, 'gm');
  return source.replace(re, '');
}

function unwrapSection(source: string, tag: string): string {
  const re = new RegExp(`^[ \\t]*// \\{\\{${tag}_(?:START|END)\\}\\}\\r?\\n`, 'gm');
  return source.replace(re, '');
}

export function buildAgentsMd(cfg: ScaffoldConfig): string {
  const lines = [
    `# AGENTS.md — ${cfg.project}`,
    '',
    'This Telegram bot project was scaffolded with **tgwebhooksetup v2.0 (Bun 1.5 + Bot API 10.5)**.',
    'Zero external runtime dependencies: native `Bun.env`, `Bun.serve()`, `bun:sqlite` / `Bun.SQL`, `Bun.write()`.',
    '',
    '## Runtime & Paths',
    `- **Project dir:** \`${cfg.projectDir}\``,
    `- **Systemd unit:** \`${cfg.project}.service\` (\`systemctl status|restart ${cfg.project}\`, \`journalctl -u ${cfg.project} -f\`)`,
    `- **Mode:** \`${cfg.botMode}\``,
    `- **Database:** \`${cfg.dbType}\`${cfg.dbType === 'sqlite' ? ` (\`./data/${cfg.project}.sqlite3\`, WAL mode)` : cfg.dbType === 'mariadb' ? ` (\`${cfg.dbName}\` via native \`Bun.SQL\`)` : ''}`,
  ];

  if (cfg.botMode === 'webhook') {
    lines.push(
      `- **Local health:** \`http://127.0.0.1:${cfg.port}/health\``,
      `- **Webhook URL:** \`${cfg.webhookDomain}${cfg.webhookPath}\``
    );
    if (cfg.miniappEnabled) {
      lines.push(
        `- **Mini App URL:** \`${cfg.webhookDomain}${cfg.miniappPath}/\``,
        `- **Mini App API:** \`${cfg.webhookDomain}${cfg.miniappPath}/api/*\` (HMAC-SHA256 \`initData\` auth)`
      );
    }
  }

  lines.push(
    '',
    '## Read Before Editing',
    '- `docs/TG_API.md` — Bot API 10.5 wrapper reference (`tg/tgApi.ts`, Rich Messages, Drafts, Stars, Keyboards, `initData`)',
    ...(cfg.miniappEnabled ? ['- `docs/MINIAPP.md` — Mini App routing, CSP, `initData` auth, file upload & smoke-test guide'] : []),
    '',
    '## Layout',
    '- `bot.ts` — entry point (config, commands, menu button, webhook/polling, shutdown)',
    '- `config.ts` — typed `Bun.env` loader',
    '- `router.ts` — update routing (put feature handlers under `handlers/{commands,callbacks,events}/` & logic in `services/`)',
    ...(cfg.botMode === 'webhook' ? ['- `server.ts` — native `Bun.serve()` HTTP server'] : []),
    ...(cfg.dbType !== 'none' ? ['- `db.ts` — database connection & repositories'] : []),
    ...(cfg.miniappEnabled ? ['- `miniapp/api.ts` & `miniapp/public/` — authenticated Mini App backend & UI'] : []),
    '- `tg/*.ts` — flat Bot API 10.5 wrapper (sync upstream with `scripts/update-tgapi.sh`)',
    '',
    '## Verification Commands',
    '```bash',
    'bun check                  # Type-check all .ts files (must report 0 errors)',
    `systemctl restart ${cfg.project} && systemctl is-active ${cfg.project}`,
    ...(cfg.botMode === 'webhook' ? ['bun run webhook:status     # Local /health + getMe + webhook + menu button'] : []),
    `journalctl -u ${cfg.project} -n 30 --no-pager`,
    '```',
    '',
    '## Rules',
    '- Keep `.env` at `chmod 600`; never print or commit `TELEGRAM_BOT_TOKEN`.',
    '- Always verify `initData` on Mini App API endpoints and check `getChatMember` admin rights for channel/group actions.',
    '- Keep file ownership set to `' + cfg.project + ':' + cfg.project + '` after editing as root.',
    ''
  );
  return lines.join('\n');
}

export async function scaffoldProject(cfg: ScaffoldConfig): Promise<void> {
  const tgSrc = resolve(cfg.repoRoot, 'templates', 'templateBun', 'tg');
  const docsSrc = resolve(cfg.repoRoot, 'templates', 'templateBun', 'docs');
  const starterSrc = resolve(cfg.repoRoot, 'templates', 'templateBun', 'starter');

  if (!existsSync(join(tgSrc, 'tgApi.ts'))) {
    throw new Error(`tg/ template missing at ${tgSrc}`);
  }
  if (!existsSync(join(starterSrc, 'bot.ts'))) {
    throw new Error(`starter template missing at ${starterSrc}`);
  }

  msg(`Scaffolding project in ${cfg.projectDir}`);
  mkdirSync(cfg.projectDir, { recursive: true });

  // Modular folders
  const dirs = [
    'handlers/commands',
    'handlers/callbacks',
    'handlers/events',
    'middlewares',
    'services',
    'models',
    'utils',
    'config',
    'logs',
    'scripts',
    'tg',
    'docs',
  ];
  if (cfg.dbType === 'sqlite') dirs.push('data');
  if (cfg.miniappEnabled) dirs.push('miniapp/public');

  for (const d of dirs) {
    const full = join(cfg.projectDir, d);
    mkdirSync(full, { recursive: true });
    if (!['logs', 'scripts', 'tg', 'docs', 'data', 'miniapp/public'].includes(d)) {
      const keep = join(full, '.gitkeep');
      if (!existsSync(keep)) writeFileSync(keep, '');
    }
  }

  // Copy tg/ Bot API 10.5 wrapper (flat *.ts — invariant for update-tgapi.sh)
  for (const file of readdirSync(tgSrc)) {
    if (!file.endsWith('.ts')) continue;
    copyFileSync(join(tgSrc, file), join(cfg.projectDir, 'tg', file));
    chmodSync(join(cfg.projectDir, 'tg', file), 0o640);
  }

  // Copy organized Bot API 10.5 & Mini App docs
  if (existsSync(docsSrc)) {
    for (const file of readdirSync(docsSrc)) {
      if (!file.endsWith('.md')) continue;
      copyFileSync(join(docsSrc, file), join(cfg.projectDir, 'docs', file));
      chmodSync(join(cfg.projectDir, 'docs', file), 0o644);
    }
  }

  // Generate project-specific AGENTS.md for instant AI agent orientation
  writeFileSync(join(cfg.projectDir, 'AGENTS.md'), buildAgentsMd(cfg), { mode: 0o644 });

  // Copy starter TypeScript files
  copyFileSync(join(starterSrc, 'config.ts'), join(cfg.projectDir, 'config.ts'));
  copyFileSync(join(starterSrc, 'router.ts'), join(cfg.projectDir, 'router.ts'));
  chmodSync(join(cfg.projectDir, 'config.ts'), 0o640);
  chmodSync(join(cfg.projectDir, 'router.ts'), 0o640);

  if (cfg.botMode === 'webhook') {
    let serverCode = readFileSync(join(starterSrc, 'server.ts'), 'utf8');
    serverCode = cfg.miniappEnabled
      ? unwrapSection(serverCode, 'MINIAPP')
      : stripSection(serverCode, 'MINIAPP');
    if (!cfg.miniappEnabled) {
      serverCode = serverCode.replace('tg: TelegramAPI,', '_tg: TelegramAPI,');
    }
    writeFileSync(join(cfg.projectDir, 'server.ts'), serverCode, { mode: 0o640 });
    copyFileSync(
      join(starterSrc, 'scripts', 'webhook-manage.ts'),
      join(cfg.projectDir, 'scripts', 'webhook-manage.ts')
    );
    chmodSync(join(cfg.projectDir, 'scripts', 'webhook-manage.ts'), 0o700);
  }

  if (cfg.miniappEnabled) {
    cpSync(join(starterSrc, 'miniapp'), join(cfg.projectDir, 'miniapp'), { recursive: true });
    chmodSync(join(cfg.projectDir, 'miniapp', 'api.ts'), 0o640);
  }

  // Wire optional db.ts & mode block into bot.ts so `bun check` passes cleanly in every mode.
  let botCode = readFileSync(join(starterSrc, 'bot.ts'), 'utf8');
  botCode =
    cfg.botMode === 'webhook'
      ? unwrapSection(botCode, 'WEBHOOK')
      : stripSection(botCode, 'WEBHOOK');
  if (cfg.dbType === 'sqlite') {
    copyFileSync(join(starterSrc, 'db.sqlite.ts'), join(cfg.projectDir, 'db.ts'));
    chmodSync(join(cfg.projectDir, 'db.ts'), 0o640);
    botCode = botCode
      .replace('// {{DB_IMPORT}}', "import { closeDb } from './db';")
      .replaceAll('// {{DB_CLOSE}}', 'closeDb();');
  } else if (cfg.dbType === 'mariadb') {
    copyFileSync(join(starterSrc, 'db.mariadb.ts'), join(cfg.projectDir, 'db.ts'));
    chmodSync(join(cfg.projectDir, 'db.ts'), 0o640);
    botCode = botCode
      .replace('// {{DB_IMPORT}}', "import { closeDb } from './db';")
      .replaceAll('// {{DB_CLOSE}}', 'await closeDb();');
  } else {
    botCode = botCode
      .replace('// {{DB_IMPORT}}\n', '')
      .replaceAll('      // {{DB_CLOSE}}\n', '')
      .replaceAll('  // {{DB_CLOSE}}\n', '');
  }
  writeFileSync(join(cfg.projectDir, 'bot.ts'), botCode, { mode: 0o640 });

  // Write .env (chmod 600)
  writeFileSync(join(cfg.projectDir, '.env'), buildEnvContent(cfg), { mode: 0o600 });

  // Write update-tgapi.sh helper (syncs tg/*.ts + docs/*.md and restarts systemd)
  const updateScript = `#!/usr/bin/env bash
# Re-copies templates/templateBun/tg/*.ts (and docs/*.md) into this project and restarts systemd.
set -euo pipefail

TG_SRC_DIR="${tgSrc}"
DOCS_SRC_DIR="${docsSrc}"
DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")"/.. && pwd)"
SERVICE="${cfg.project}"

[[ -f "$TG_SRC_DIR/tgApi.ts" ]] || { echo "[ERROR] Template not found at $TG_SRC_DIR" >&2; exit 1; }

echo "[INFO] Copying $TG_SRC_DIR/*.ts -> $DIR/tg/"
cp -f "$TG_SRC_DIR"/*.ts "$DIR/tg/"
chmod 640 "$DIR/tg"/*.ts
chown "$SERVICE:$SERVICE" "$DIR/tg"/*.ts 2>/dev/null || true

if [[ -d "$DOCS_SRC_DIR" ]]; then
  mkdir -p "$DIR/docs"
  cp -f "$DOCS_SRC_DIR"/*.md "$DIR/docs/"
  chmod 644 "$DIR/docs"/*.md
  chown "$SERVICE:$SERVICE" "$DIR/docs"/*.md 2>/dev/null || true
fi

echo "[INFO] Restarting service: $SERVICE"
systemctl restart "$SERVICE"
systemctl --no-pager status "$SERVICE" | head -n 10
`;
  const updatePath = join(cfg.projectDir, 'scripts', 'update-tgapi.sh');
  writeFileSync(updatePath, updateScript, { mode: 0o700 });
  chmodSync(join(cfg.projectDir, 'scripts'), 0o700);
  chmodSync(updatePath, 0o700);

  // Write minimal zero-runtime-dependency package.json
  const scripts: Record<string, string> = {
    start: 'bun run bot.ts',
    dev: 'bun --watch run bot.ts',
    check: 'bun check',
  };
  if (cfg.botMode === 'webhook') {
    scripts['webhook:info'] = 'bun run scripts/webhook-manage.ts info';
    scripts['webhook:set'] = 'bun run scripts/webhook-manage.ts set';
    scripts['webhook:delete'] = 'bun run scripts/webhook-manage.ts delete';
    scripts['webhook:test'] = 'bun run scripts/webhook-manage.ts test';
    scripts['webhook:me'] = 'bun run scripts/webhook-manage.ts me';
    scripts['webhook:menu'] = 'bun run scripts/webhook-manage.ts menu';
    scripts['webhook:status'] = 'bun run scripts/webhook-manage.ts status';
  }

  writeFileSync(
    join(cfg.projectDir, 'package.json'),
    `${JSON.stringify(
      {
        name: cfg.project,
        version: '0.1.0',
        private: true,
        type: 'module',
        scripts,
        devDependencies: {
          '@types/bun': 'latest',
        },
      },
      null,
      2
    )}\n`,
    { mode: 0o644 }
  );

  // Write modern Bun 1.5 tsconfig.json
  writeFileSync(
    join(cfg.projectDir, 'tsconfig.json'),
    `${JSON.stringify(
      {
        compilerOptions: {
          lib: ['ESNext'],
          target: 'ESNext',
          module: 'Preserve',
          moduleResolution: 'bundler',
          moduleDetection: 'force',
          allowJs: true,
          types: ['bun'],
          allowImportingTsExtensions: true,
          verbatimModuleSyntax: true,
          noEmit: true,
          strict: true,
          skipLibCheck: true,
        },
        include: ['**/*.ts'],
        exclude: ['node_modules', 'miniapp/public/**'],
      },
      null,
      2
    )}\n`,
    { mode: 0o644 }
  );

  writeFileSync(
    join(cfg.projectDir, '.gitignore'),
    'node_modules/\n.env\n.bun/\nbun.lock\nbun.lockb\nlogs/\ndata/\n',
    { mode: 0o644 }
  );

  // Ownership & strict permissions
  await ensureSystemUser(cfg.project);
  await runChecked(['chown', '-R', `${cfg.project}:${cfg.project}`, cfg.projectDir]);
  chmodSync(join(cfg.projectDir, '.env'), 0o600);

  // Install @types/bun dev dependency as the service user
  msg('Installing @types/bun dev types via bun install');
  await runChecked(
    ['sudo', '-u', cfg.project, 'env', `HOME=${cfg.projectDir}`, cfg.bunBin, 'install'],
    { cwd: cfg.projectDir, inherit: true }
  );
}
