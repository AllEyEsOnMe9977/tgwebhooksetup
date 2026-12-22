// tg/payments.ts
// Invoices, Telegram Stars, subscriptions, and Gifts (Bot API 10.5).

import { TelegramHttpClient } from './httpClient';
import type {
  Gifts,
  LabeledPrice,
  StarAmount,
  StarTransactions,
  TelegramParams,
} from './types';

export class TelegramPayments extends TelegramHttpClient {
  // ===== Invoices & Checkout =====
  sendInvoice(
    chat_id: number | string,
    title: string,
    description: string,
    payload: string,
    provider_token: string,
    currency: string,
    prices: LabeledPrice[],
    options: TelegramParams = {}
  ) {
    return this._call('sendInvoice', {
      chat_id,
      title,
      description,
      payload,
      provider_token,
      currency,
      prices,
      ...options,
    });
  }

  createInvoiceLink(
    title: string,
    description: string,
    payload: string,
    provider_token: string,
    currency: string,
    prices: LabeledPrice[],
    options: TelegramParams = {}
  ) {
    return this._call<string>('createInvoiceLink', {
      title,
      description,
      payload,
      provider_token,
      currency,
      prices,
      ...options,
    });
  }

  answerShippingQuery(
    shipping_query_id: string,
    ok: boolean,
    options: TelegramParams = {}
  ) {
    return this._call<boolean>('answerShippingQuery', { shipping_query_id, ok, ...options });
  }

  answerPreCheckoutQuery(
    pre_checkout_query_id: string,
    ok: boolean,
    error_message?: string
  ) {
    return this._call<boolean>('answerPreCheckoutQuery', {
      pre_checkout_query_id,
      ok,
      error_message,
    });
  }

  // ===== Telegram Stars =====
  getMyStarBalance() {
    return this._call<StarAmount>('getMyStarBalance', {}, false);
  }

  getStarTransactions(options: { offset?: number; limit?: number } = {}) {
    return this._call<StarTransactions>('getStarTransactions', options, false);
  }

  refundStarPayment(user_id: number, telegram_payment_charge_id: string) {
    return this._call<boolean>('refundStarPayment', { user_id, telegram_payment_charge_id });
  }

  editUserStarSubscription(
    user_id: number,
    telegram_payment_charge_id: string,
    is_canceled: boolean
  ) {
    return this._call<boolean>('editUserStarSubscription', {
      user_id,
      telegram_payment_charge_id,
      is_canceled,
    });
  }

  // ===== Gifts =====
  getAvailableGifts() {
    return this._call<Gifts>('getAvailableGifts', {}, false);
  }

  sendGift(gift_id: string, options: TelegramParams = {}) {
    return this._call<boolean>('sendGift', { gift_id, ...options });
  }

  giftPremiumSubscription(
    user_id: number,
    month_count: number,
    star_count: number,
    options: TelegramParams = {}
  ) {
    return this._call<boolean>('giftPremiumSubscription', {
      user_id,
      month_count,
      star_count,
      ...options,
    });
  }

  getUserGifts(user_id: number, options: TelegramParams = {}) {
    return this._call('getUserGifts', { user_id, ...options }, false);
  }

  getChatGifts(chat_id: number | string, options: TelegramParams = {}) {
    return this._call('getChatGifts', { chat_id, ...options }, false);
  }

  getUniqueGift(name: string) {
    return this._call('getUniqueGift', { name }, false);
  }

  convertGiftToStars(business_connection_id: string, owned_gift_id: string) {
    return this._call<boolean>('convertGiftToStars', { business_connection_id, owned_gift_id });
  }

  upgradeGift(business_connection_id: string, owned_gift_id: string, options: TelegramParams = {}) {
    return this._call<boolean>('upgradeGift', { business_connection_id, owned_gift_id, ...options });
  }

  transferGift(
    business_connection_id: string,
    owned_gift_id: string,
    new_owner_chat_id: number,
    star_count?: number
  ) {
    return this._call<boolean>('transferGift', {
      business_connection_id,
      owned_gift_id,
      new_owner_chat_id,
      star_count,
    });
  }
}
