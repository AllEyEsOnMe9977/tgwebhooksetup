// bot.ts — Bun 1.5 Telegram Bot entry point (Bot API 10.5).
// Supports webhook mode (with optional Mini App) and long-polling mode.
import { loadConfig } from './config';
import { createUpdateHandler } from './router';
import { ALL_ALLOWED_UPDATES, TelegramAPI } from './tg/tgApi';
// {{DB_IMPORT}}

const config = loadConfig();
export const tg = new TelegramAPI(config.botToken, { logger: console });
const handleUpdate = createUpdateHandler(tg, config);

console.log(`[bot] Mode: ${config.botMode} | Bun ${Bun.version}`);
if (config.ownerChatIds.length) {
  console.log('[bot] Owner IDs:', config.ownerChatIds);
}

async function configureBotMetadata(): Promise<void> {
  const commands = [
    { command: 'start', description: 'Start the bot' },
    { command: 'help', description: 'Show available commands' },
  ];
  if (config.miniappEnabled) {
    commands.push({ command: 'app', description: `Open ${config.miniappTitle}` });
  }
  try {
    await tg.setMyCommands(commands);
  } catch (err) {
    console.warn('[bot] setMyCommands failed (non-fatal):', err);
  }

  if (config.miniappEnabled && config.miniappSetMenuButton && config.miniappUrl) {
    try {
      await tg.setChatMenuButton({
        menu_button: {
          type: 'web_app',
          text: config.miniappTitle,
          web_app: { url: config.miniappUrl },
        },
      });
      console.log(`[bot] Menu button configured -> ${config.miniappUrl}`);
    } catch (err) {
      console.warn('[bot] setChatMenuButton failed (non-fatal):', err);
    }
  }
}

async function notifyOwners(): Promise<void> {
  for (const chatId of config.ownerChatIds) {
    try {
      const text = config.miniappEnabled
        ? `Bot started (Bun ${Bun.version})\nMini App: ${config.miniappUrl}`
        : `Bot started (Bun ${Bun.version})`;
      await tg.sendMessage(chatId, text);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[bot] Failed to notify owner ${chatId}: ${msg}`);
    }
  }
}

async function main(): Promise<void> {
  // {{WEBHOOK_START}}
  if (config.botMode === 'webhook') {
    const { startWebhookServer } = await import('./server');
    const server = startWebhookServer(tg, config, handleUpdate);

    await configureBotMetadata();
    await tg.setWebhook(config.webhookUrl, {
      secret_token: config.secretToken,
      max_connections: 100,
      allowed_updates: [...ALL_ALLOWED_UPDATES],
      drop_pending_updates: true,
    });
    console.log('[bot] Webhook registered with Telegram.');
    await notifyOwners();

    const shutdown = async () => {
      console.log('[bot] Shutting down...');
      server.stop(true);
      // {{DB_CLOSE}}
      process.exit(0);
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
    return;
  }
  // {{WEBHOOK_END}}

  // Polling mode
  await tg.deleteWebhook();
  await configureBotMetadata();
  await notifyOwners();

  let offset = 0;
  let running = true;
  process.once('SIGINT', () => {
    running = false;
  });
  process.once('SIGTERM', () => {
    running = false;
  });

  console.log('[bot] Polling for updates...');
  while (running) {
    try {
      const updates = await tg.getUpdates({
        offset,
        timeout: 30,
        allowed_updates: [...ALL_ALLOWED_UPDATES],
      });
      for (const update of updates) {
        offset = update.update_id + 1;
        await handleUpdate(update);
      }
    } catch (err) {
      console.error('[bot] Polling error:', err);
      await Bun.sleep(2_000);
    }
  }
  // {{DB_CLOSE}}
}

await main();
