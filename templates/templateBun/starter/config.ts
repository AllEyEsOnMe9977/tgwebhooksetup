// config.ts — Typed environment configuration loaded natively by Bun (`Bun.env`).
// Zero `dotenv` dependency required: Bun automatically loads `.env` from cwd.

export type BotMode = 'webhook' | 'polling';
export type DbType = 'none' | 'sqlite' | 'mariadb';

export interface BotConfig {
  botMode: BotMode;
  botToken: string;
  secretToken: string;
  ownerChatIds: string[];
  webhookDomain: string;
  webhookPath: string;
  webhookUrl: string;
  port: number;
  miniappEnabled: boolean;
  miniappPath: string;
  miniappTitle: string;
  miniappSetMenuButton: boolean;
  miniappUrl: string;
  dbType: DbType;
  dbFile: string;
  dbHost: string;
  dbPort: number;
  dbName: string;
  dbUser: string;
  dbPass: string;
}

function normalizePath(value: string | undefined, fallback: string): string {
  const raw = (value || fallback).trim();
  if (!raw || raw === '/') return fallback;
  const withLead = raw.startsWith('/') ? raw : `/${raw}`;
  return withLead.replace(/\/+$/, '');
}

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  return /^(1|true|yes|y|on)$/i.test(value.trim());
}

export function loadConfig(): BotConfig {
  const env = Bun.env;
  const botMode: BotMode = env.BOT_MODE === 'polling' ? 'polling' : 'webhook';
  const botToken = (env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!botToken) {
    throw new Error('Missing TELEGRAM_BOT_TOKEN in .env');
  }

  const ownerChatIds = (env.BOT_OWNER_CHAT_IDS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  const webhookDomain = (env.WEBHOOK_DOMAIN || '').trim().replace(/\/+$/, '');
  const webhookPath = normalizePath(env.WEBHOOK_PATH, '/webhook');
  const secretToken = (env.TELEGRAM_SECRET || '').trim();
  const port = Number.parseInt(env.PORT || '0', 10);

  if (botMode === 'webhook') {
    if (!webhookDomain || !secretToken || !Number.isInteger(port) || port <= 0 || port > 65535) {
      throw new Error(
        'Missing or invalid WEBHOOK_DOMAIN / TELEGRAM_SECRET / PORT in .env for webhook mode'
      );
    }
  }

  const miniappEnabled = botMode === 'webhook' && parseBool(env.MINIAPP_ENABLED, false);
  const miniappPath = normalizePath(env.MINIAPP_PATH, '/miniapp');
  const miniappTitle = (env.MINIAPP_TITLE || 'Open App').trim();
  const miniappSetMenuButton = parseBool(env.MINIAPP_SET_MENU_BUTTON, true);

  const rawDb = (env.DB_TYPE || 'none').trim().toLowerCase();
  const dbType: DbType = rawDb === 'sqlite' || rawDb === 'mariadb' ? rawDb : 'none';

  return {
    botMode,
    botToken,
    secretToken,
    ownerChatIds,
    webhookDomain,
    webhookPath,
    webhookUrl: webhookDomain ? `${webhookDomain}${webhookPath}` : '',
    port,
    miniappEnabled,
    miniappPath,
    miniappTitle,
    miniappSetMenuButton,
    miniappUrl: miniappEnabled && webhookDomain ? `${webhookDomain}${miniappPath}/` : '',
    dbType,
    dbFile: (env.DB_FILE || './data/bot.sqlite3').trim(),
    dbHost: (env.DB_HOST || '127.0.0.1').trim(),
    dbPort: Number.parseInt(env.DB_PORT || '3306', 10) || 3306,
    dbName: (env.DB_NAME || '').trim(),
    dbUser: (env.DB_USER || '').trim(),
    dbPass: env.DB_PASS || '',
  };
}
