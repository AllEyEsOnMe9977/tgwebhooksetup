// tg/keyboards.ts
// Lightweight fluent builders for InlineKeyboardMarkup and ReplyKeyboardMarkup.

import type {
  ForceReply,
  InlineKeyboardButton,
  InlineKeyboardMarkup,
  KeyboardButton,
  ReplyKeyboardMarkup,
  ReplyKeyboardRemove,
} from './types';

export class InlineKeyboard {
  private rows: InlineKeyboardButton[][] = [[]];

  private push(btn: InlineKeyboardButton): this {
    this.rows[this.rows.length - 1].push(btn);
    return this;
  }

  text(label: string, callback_data: string, extra: Partial<InlineKeyboardButton> = {}): this {
    return this.push({ text: label, callback_data, ...extra });
  }

  url(label: string, url: string, extra: Partial<InlineKeyboardButton> = {}): this {
    return this.push({ text: label, url, ...extra });
  }

  webApp(label: string, url: string, extra: Partial<InlineKeyboardButton> = {}): this {
    return this.push({ text: label, web_app: { url }, ...extra });
  }

  copyText(label: string, copyValue: string, extra: Partial<InlineKeyboardButton> = {}): this {
    return this.push({ text: label, copy_text: { text: copyValue }, ...extra });
  }

  switchInline(label: string, query: string = '', currentChat: boolean = false): this {
    return this.push(
      currentChat
        ? { text: label, switch_inline_query_current_chat: query }
        : { text: label, switch_inline_query: query }
    );
  }

  pay(label: string): this {
    return this.push({ text: label, pay: true });
  }

  row(): this {
    if (this.rows[this.rows.length - 1].length > 0) {
      this.rows.push([]);
    }
    return this;
  }

  build(options: { force_reply?: boolean } = {}): InlineKeyboardMarkup {
    const inline_keyboard = this.rows.filter(r => r.length > 0);
    return options.force_reply ? { inline_keyboard, force_reply: true } : { inline_keyboard };
  }
}

export class ReplyKeyboard {
  private rows: KeyboardButton[][] = [[]];

  private push(btn: KeyboardButton): this {
    this.rows[this.rows.length - 1].push(btn);
    return this;
  }

  text(label: string, extra: Partial<KeyboardButton> = {}): this {
    return this.push({ text: label, ...extra });
  }

  webApp(label: string, url: string): this {
    return this.push({ text: label, web_app: { url } });
  }

  contact(label: string): this {
    return this.push({ text: label, request_contact: true });
  }

  location(label: string): this {
    return this.push({ text: label, request_location: true });
  }

  row(): this {
    if (this.rows[this.rows.length - 1].length > 0) {
      this.rows.push([]);
    }
    return this;
  }

  build(options: Omit<ReplyKeyboardMarkup, 'keyboard'> = {}): ReplyKeyboardMarkup {
    return {
      keyboard: this.rows.filter(r => r.length > 0),
      resize_keyboard: true,
      ...options,
    };
  }
}

export function removeKeyboard(selective?: boolean): ReplyKeyboardRemove {
  return selective !== undefined
    ? { remove_keyboard: true, selective }
    : { remove_keyboard: true };
}

export function forceReply(options: Omit<ForceReply, 'force_reply'> = {}): ForceReply {
  return { force_reply: true, ...options };
}
