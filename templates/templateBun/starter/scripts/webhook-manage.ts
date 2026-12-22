// scripts/webhook-manage.ts — Bun TypeScript helper to inspect and manage bot webhook & menu button.
// Usage: bun run scripts/webhook-manage.ts <info|set|delete|test|me|menu> [set]

import { loadConfig } from '../config';
import { ALL_ALLOWED_UPDATES, TelegramAPI } from '../tg/tgApi';

const config = loadConfig();
const tg = new TelegramAPI(config.botToken, { logger: console });
const [cmd, sub] = process.argv.slice(2);

function printJson(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

switch (cmd) {
  case 'info':
    printJson(await tg.getWebhookInfo());
    break;

  case 'set':
    if (config.botMode !== 'webhook') {
      throw new Error('BOT_MODE is not webhook in .env');
    }
    printJson(
      await tg.setWebhook(config.webhookUrl, {
        secret_token: config.secretToken,
        max_connections: 100,
        allowed_updates: [...ALL_ALLOWED_UPDATES],
        drop_pending_updates: true,
      })
    );
    break;

  case 'delete':
    printJson(await tg.deleteWebhook());
    break;

  case 'me':
    printJson(await tg.getMe());
    break;

  case 'menu':
    if (sub === 'set') {
      if (!config.miniappEnabled || !config.miniappUrl) {
        throw new Error('Mini App is not enabled in .env');
      }
      printJson(
        await tg.setChatMenuButton({
          menu_button: {
            type: 'web_app',
            text: config.miniappTitle,
            web_app: { url: config.miniappUrl },
          },
        })
      );
    } else {
      printJson(await tg.getChatMenuButton());
    }
    break;

  case 'test': {
    if (config.botMode !== 'webhook') {
      throw new Error('BOT_MODE is not webhook in .env');
    }
    const res = await fetch(config.webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Bot-Api-Secret-Token': config.secretToken,
      },
      body: JSON.stringify({
        update_id: 1,
        message: {
          message_id: 1,
          date: Math.floor(Date.now() / 1000),
          text: '/ping_test',
          chat: { id: 1, type: 'private' },
        },
      }),
    });
    console.log(`HTTP ${res.status}: ${await res.text()}`);
    if (!res.ok) process.exit(1);
    break;
  }

  case 'status': {
    let localHealth: unknown = null;
    if (config.botMode === 'webhook' && config.port) {
      try {
        const res = await fetch(`http://127.0.0.1:${config.port}/health`, {
          signal: AbortSignal.timeout(2_000),
        });
        localHealth = { status: res.status, body: await res.json().catch(() => null) };
      } catch (err) {
        localHealth = { error: err instanceof Error ? err.message : String(err) };
      }
    }
    const [me, webhook, menu] = await Promise.all([
      tg.getMe(),
      tg.getWebhookInfo(),
      tg.getChatMenuButton(),
    ]);
    printJson({ mode: config.botMode, localHealth, me, webhook, menu });
    break;
  }

  default:
    console.log('Usage: bun run scripts/webhook-manage.ts {status|info|set|delete|test|me|menu [set]}');
    process.exit(1);
}
