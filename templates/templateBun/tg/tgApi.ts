// tg/tgApi.ts
// Public entry point for the modular Telegram Bot API 10.5 wrapper (Bun-native).
// Composes messaging, chatInfo, files, payments, and webhook into a single TelegramAPI class.

import { TelegramHttpClient, TelegramApiError } from './httpClient';
import { TelegramMessaging } from './messaging';
import { TelegramChatInfo } from './chatInfo';
import { TelegramFiles } from './files';
import { TelegramPayments } from './payments';
import { TelegramWebhook, ALL_ALLOWED_UPDATES } from './webhook';
import { applyMixins } from './mixin';

import type { TelegramAPIOptions } from './types';

export * from './types';
export * from './miniapp';
export * from './keyboards';
export { TelegramApiError, ALL_ALLOWED_UPDATES };

export class TelegramAPI extends TelegramHttpClient {
  constructor(botToken: string, options: TelegramAPIOptions = {}) {
    super(botToken, options);
  }
}

applyMixins(TelegramAPI, [
  TelegramMessaging,
  TelegramChatInfo,
  TelegramFiles,
  TelegramPayments,
  TelegramWebhook,
]);

export interface TelegramAPI
  extends TelegramMessaging,
    TelegramChatInfo,
    TelegramFiles,
    TelegramPayments,
    TelegramWebhook {}
