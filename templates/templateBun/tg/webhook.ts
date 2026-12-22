// tg/webhook.ts
// Webhook management, long-polling, and Bot API 10.5 update types.

import { TelegramHttpClient } from './httpClient';
import type { AllowedUpdateType, TelegramParams, TelegramUpdate, WebhookInfo } from './types';

/** All 29 official Telegram Bot API 10.5 update types. */
export const ALL_ALLOWED_UPDATES: readonly AllowedUpdateType[] = [
  'message',
  'edited_message',
  'channel_post',
  'edited_channel_post',
  'business_connection',
  'business_message',
  'edited_business_message',
  'deleted_business_messages',
  'guest_message',
  'message_reaction',
  'message_reaction_count',
  'inline_query',
  'chosen_inline_result',
  'callback_query',
  'widget_query',
  'shared_widget_query',
  'shipping_query',
  'pre_checkout_query',
  'purchased_paid_media',
  'poll',
  'poll_answer',
  'my_chat_member',
  'chat_member',
  'chat_join_request',
  'chat_boost',
  'removed_chat_boost',
  'managed_bot',
  'subscription',
  'stopped_message_generation',
] as const;

export class TelegramWebhook extends TelegramHttpClient {
  /** Uses POST JSON so `allowed_updates` arrays are transmitted reliably. */
  getUpdates(options: TelegramParams = {}) {
    return this._call<TelegramUpdate[]>('getUpdates', options, true);
  }

  setWebhook(url: string, options: TelegramParams = {}) {
    return this._call<boolean>('setWebhook', { url, ...options });
  }

  deleteWebhook(options: { drop_pending_updates?: boolean } = {}) {
    return this._call<boolean>('deleteWebhook', options);
  }

  getWebhookInfo() {
    return this._call<WebhookInfo>('getWebhookInfo', {}, false);
  }

  logOut() {
    return this._call<boolean>('logOut');
  }

  close() {
    return this._call<boolean>('close');
  }
}
