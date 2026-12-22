// router.ts — Starter Telegram update router.
// Extend by adding modules under handlers/commands, handlers/callbacks, handlers/events.

import { InlineKeyboard } from './tg/tgApi';
import type { TelegramAPI, TelegramUpdate } from './tg/tgApi';
import type { BotConfig } from './config';

function logUpdate(update: TelegramUpdate): void {
  const msg =
    update.message ||
    update.edited_message ||
    update.channel_post ||
    update.edited_channel_post ||
    update.business_message ||
    update.guest_message;

  if (msg) {
    console.log('[update]', {
      id: update.update_id,
      from: msg.from?.id,
      chat: msg.chat?.id,
      text: msg.text?.slice(0, 80),
      webAppData: Boolean(msg.web_app_data),
    });
    return;
  }

  if (update.callback_query) {
    console.log('[update:callback]', {
      id: update.update_id,
      from: update.callback_query.from.id,
      data: update.callback_query.data,
    });
    return;
  }

  const kind = Object.keys(update).find(k => k !== 'update_id') || 'unknown';
  console.log(`[update:${kind}]`, { id: update.update_id });
}

export function createUpdateHandler(tg: TelegramAPI, config: BotConfig) {
  const isOwner = (userId: number | string | undefined): boolean =>
    userId !== undefined && config.ownerChatIds.includes(String(userId));

  return async function handleUpdate(update: TelegramUpdate): Promise<void> {
    logUpdate(update);

    const msg = update.message;
    if (msg?.chat?.id !== undefined) {
      const chatId = msg.chat.id;
      const text = (msg.text || '').trim();
      const command = text.split(/\s+/)[0]?.split('@')[0];

      if (msg.web_app_data) {
        await tg.sendMessage(
          chatId,
          `Received Mini App data (${msg.web_app_data.button_text}):\n${msg.web_app_data.data}`
        );
        return;
      }

      if (command === '/start') {
        const kb = new InlineKeyboard();
        if (config.miniappEnabled && config.miniappUrl) {
          kb.webApp(`Open ${config.miniappTitle}`, config.miniappUrl).row();
        }
        kb.text('Ping', 'ping');

        const roleNote = isOwner(msg.from?.id) ? '\nOwner access verified.' : '';
        const greeting = `Bot is online and powered by Bun ${Bun.version}.${roleNote}`;
        await tg.sendMessage(chatId, greeting, { reply_markup: kb.build() });
        return;
      }

      if (command === '/app') {
        if (config.miniappEnabled && config.miniappUrl) {
          const kb = new InlineKeyboard().webApp(`Open ${config.miniappTitle}`, config.miniappUrl);
          await tg.sendMessage(chatId, `Launch ${config.miniappTitle}:`, {
            reply_markup: kb.build(),
          });
        } else {
          await tg.sendMessage(chatId, 'Mini App is not enabled for this bot.');
        }
        return;
      }

      if (command === '/help') {
        const lines = [
          'Available commands:',
          '/start - Start the bot',
          '/help - Show this help message',
        ];
        if (config.miniappEnabled) {
          lines.push(`/app - Open ${config.miniappTitle}`);
        }
        await tg.sendMessage(chatId, lines.join('\n'));
        return;
      }
    }

    if (update.callback_query) {
      const cb = update.callback_query;
      if (cb.data === 'ping') {
        await tg.answerCallbackQuery(cb.id, { text: `Pong! Bun ${Bun.version}` });
        return;
      }
      await tg.answerCallbackQuery(cb.id);
      return;
    }

    if (update.pre_checkout_query) {
      // Implement order validation before approving payments in production.
      await tg.answerPreCheckoutQuery(update.pre_checkout_query.id, true);
    }
  };
}
