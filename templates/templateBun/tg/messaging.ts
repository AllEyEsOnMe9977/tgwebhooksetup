// tg/messaging.ts
// Messaging, streaming drafts, rich messages, widgets, media, ephemeral messages,
// reactions, edits, deletes, callbacks, inline/guest/webapp queries (Bot API 10.5).

import { TelegramHttpClient } from './httpClient';
import type {
  InputFile,
  InputRichMessage,
  ReactionType,
  TelegramMessage,
  TelegramParams,
} from './types';

export class TelegramMessaging extends TelegramHttpClient {
  // ===== Core Messaging & Streaming =====
  sendMessage(chat_id: number | string, text: string, options: TelegramParams = {}) {
    return this._call<TelegramMessage>('sendMessage', { chat_id, text, ...options });
  }

  /** Stream a partial plain/formatted message draft (Bot API 9.x / 10.x). */
  sendMessageDraft(
    chat_id: number | string,
    draft_id: number,
    text: string,
    options: TelegramParams = {}
  ) {
    return this._call('sendMessageDraft', { chat_id, draft_id, text, ...options });
  }

  /** Send a structured rich message (blocks, markdown, or html). */
  sendRichMessage(
    chat_id: number | string,
    rich_message: InputRichMessage,
    options: TelegramParams = {}
  ) {
    return this._call<TelegramMessage>('sendRichMessage', { chat_id, rich_message, ...options });
  }

  /**
   * Stream a rich message draft.
   * Supports both modern `(chat_id, draft_id, rich_message, options)`
   * and legacy `(chat_id, rich_message, options)` call signatures.
   */
  sendRichMessageDraft(
    chat_id: number | string,
    draftIdOrRich: number | InputRichMessage,
    richOrOptions?: InputRichMessage | TelegramParams,
    options: TelegramParams = {}
  ) {
    if (typeof draftIdOrRich === 'number') {
      return this._call('sendRichMessageDraft', {
        chat_id,
        draft_id: draftIdOrRich,
        rich_message: richOrOptions,
        ...options,
      });
    }
    return this._call('sendRichMessageDraft', {
      chat_id,
      rich_message: draftIdOrRich,
      ...(richOrOptions as TelegramParams | undefined),
    });
  }

  // ===== Widgets (Bot API 10.4+) =====
  sendWidget(chat_id: number | string, html: string, options: TelegramParams = {}) {
    return this._call<TelegramMessage>('sendWidget', { chat_id, html, ...options });
  }

  sendSharedWidget(chat_id: number | string, widget_id: string, options: TelegramParams = {}) {
    return this._call<TelegramMessage>('sendSharedWidget', { chat_id, widget_id, ...options });
  }

  // ===== Forward & Copy =====
  forwardMessage(
    chat_id: number | string,
    from_chat_id: number | string,
    message_id: number,
    options: TelegramParams = {}
  ) {
    return this._call<TelegramMessage>('forwardMessage', {
      chat_id,
      from_chat_id,
      message_id,
      ...options,
    });
  }

  forwardMessages(
    chat_id: number | string,
    from_chat_id: number | string,
    message_ids: number[],
    options: TelegramParams = {}
  ) {
    return this._call('forwardMessages', { chat_id, from_chat_id, message_ids, ...options });
  }

  copyMessage(
    chat_id: number | string,
    from_chat_id: number | string,
    message_id: number,
    options: TelegramParams = {}
  ) {
    return this._call<{ message_id: number }>('copyMessage', {
      chat_id,
      from_chat_id,
      message_id,
      ...options,
    });
  }

  copyMessages(
    chat_id: number | string,
    from_chat_id: number | string,
    message_ids: number[],
    options: TelegramParams = {}
  ) {
    return this._call('copyMessages', { chat_id, from_chat_id, message_ids, ...options });
  }

  // ===== Media (accepts URL/file_id string OR binary Blob/File/Uint8Array) =====
  sendPhoto(chat_id: number | string, photo: InputFile, options: TelegramParams = {}) {
    return this._call<TelegramMessage>('sendPhoto', { chat_id, photo, ...options });
  }

  sendLivePhoto(
    chat_id: number | string,
    live_photo: InputFile,
    photo: InputFile,
    options: TelegramParams = {}
  ) {
    return this._call<TelegramMessage>('sendLivePhoto', {
      chat_id,
      live_photo,
      photo,
      ...options,
    });
  }

  sendDocument(chat_id: number | string, document: InputFile, options: TelegramParams = {}) {
    return this._call<TelegramMessage>('sendDocument', { chat_id, document, ...options });
  }

  sendAudio(chat_id: number | string, audio: InputFile, options: TelegramParams = {}) {
    return this._call<TelegramMessage>('sendAudio', { chat_id, audio, ...options });
  }

  sendVideo(chat_id: number | string, video: InputFile, options: TelegramParams = {}) {
    return this._call<TelegramMessage>('sendVideo', { chat_id, video, ...options });
  }

  sendAnimation(chat_id: number | string, animation: InputFile, options: TelegramParams = {}) {
    return this._call<TelegramMessage>('sendAnimation', { chat_id, animation, ...options });
  }

  sendVoice(chat_id: number | string, voice: InputFile, options: TelegramParams = {}) {
    return this._call<TelegramMessage>('sendVoice', { chat_id, voice, ...options });
  }

  sendVideoNote(chat_id: number | string, video_note: InputFile, options: TelegramParams = {}) {
    return this._call<TelegramMessage>('sendVideoNote', { chat_id, video_note, ...options });
  }

  sendSticker(chat_id: number | string, sticker: InputFile, options: TelegramParams = {}) {
    return this._call<TelegramMessage>('sendSticker', { chat_id, sticker, ...options });
  }

  sendMediaGroup(chat_id: number | string, media: unknown[], options: TelegramParams = {}) {
    return this._call<TelegramMessage[]>('sendMediaGroup', { chat_id, media, ...options });
  }

  sendPaidMedia(
    chat_id: number | string,
    star_count: number,
    media: unknown[],
    options: TelegramParams = {}
  ) {
    return this._call<TelegramMessage>('sendPaidMedia', {
      chat_id,
      star_count,
      media,
      ...options,
    });
  }

  // ===== Location, Venue, Contact, Poll, Checklist, Dice =====
  sendLocation(
    chat_id: number | string,
    latitude: number,
    longitude: number,
    options: TelegramParams = {}
  ) {
    return this._call<TelegramMessage>('sendLocation', { chat_id, latitude, longitude, ...options });
  }

  sendVenue(
    chat_id: number | string,
    latitude: number,
    longitude: number,
    title: string,
    address: string,
    options: TelegramParams = {}
  ) {
    return this._call<TelegramMessage>('sendVenue', {
      chat_id,
      latitude,
      longitude,
      title,
      address,
      ...options,
    });
  }

  sendContact(
    chat_id: number | string,
    phone_number: string,
    first_name: string,
    options: TelegramParams = {}
  ) {
    return this._call<TelegramMessage>('sendContact', {
      chat_id,
      phone_number,
      first_name,
      ...options,
    });
  }

  sendPoll(
    chat_id: number | string,
    question: string,
    pollOptions: unknown[],
    options: TelegramParams = {}
  ) {
    return this._call<TelegramMessage>('sendPoll', {
      chat_id,
      question,
      options: pollOptions,
      ...options,
    });
  }

  sendChecklist(
    business_connection_id: string,
    chat_id: number | string,
    checklist: Record<string, unknown>,
    options: TelegramParams = {}
  ) {
    return this._call<TelegramMessage>('sendChecklist', {
      business_connection_id,
      chat_id,
      checklist,
      ...options,
    });
  }

  sendDice(chat_id: number | string, options: TelegramParams = {}) {
    return this._call<TelegramMessage>('sendDice', { chat_id, ...options });
  }

  // ===== Reactions =====
  setMessageReaction(
    chat_id: number | string,
    message_id: number,
    reaction: string | string[] | ReactionType[],
    options: { is_big?: boolean } & TelegramParams = {}
  ) {
    const formatted: ReactionType[] = Array.isArray(reaction)
      ? reaction.map(item =>
          typeof item === 'string' ? { type: 'emoji', emoji: item } : item
        )
      : [{ type: 'emoji', emoji: reaction }];

    return this._call('setMessageReaction', {
      chat_id,
      message_id,
      reaction: formatted,
      ...options,
    });
  }

  deleteMessageReaction(chat_id: number | string, message_id: number, reaction?: ReactionType) {
    return this._call('deleteMessageReaction', { chat_id, message_id, reaction });
  }

  deleteAllMessageReactions(chat_id: number | string, message_id: number) {
    return this._call('deleteAllMessageReactions', { chat_id, message_id });
  }

  // ===== Editing & Deleting =====
  editMessageText(
    chat_id: number | string,
    message_id: number,
    text: string,
    options: TelegramParams = {}
  ) {
    return this._call('editMessageText', { chat_id, message_id, text, ...options });
  }

  editMessageCaption(
    chat_id: number | string,
    message_id: number,
    options: TelegramParams = {}
  ) {
    return this._call('editMessageCaption', { chat_id, message_id, ...options });
  }

  editMessageMedia(
    chat_id: number | string,
    message_id: number,
    media: Record<string, unknown>,
    options: TelegramParams = {}
  ) {
    return this._call('editMessageMedia', { chat_id, message_id, media, ...options });
  }

  editMessageReplyMarkup(
    chat_id: number | string,
    message_id: number,
    reply_markup?: unknown,
    options: TelegramParams = {}
  ) {
    return this._call('editMessageReplyMarkup', {
      chat_id,
      message_id,
      reply_markup,
      ...options,
    });
  }

  editMessageLiveLocation(
    latitude: number,
    longitude: number,
    options: TelegramParams = {}
  ) {
    return this._call('editMessageLiveLocation', { latitude, longitude, ...options });
  }

  stopMessageLiveLocation(options: TelegramParams = {}) {
    return this._call('stopMessageLiveLocation', options);
  }

  editMessageChecklist(
    business_connection_id: string,
    chat_id: number | string,
    message_id: number,
    checklist: Record<string, unknown>,
    options: TelegramParams = {}
  ) {
    return this._call('editMessageChecklist', {
      business_connection_id,
      chat_id,
      message_id,
      checklist,
      ...options,
    });
  }

  editMessageWidgetData(data: string, options: TelegramParams = {}) {
    return this._call('editMessageWidgetData', { data, ...options });
  }

  editSharedWidgetData(widget_id: string, public_data: string) {
    return this._call('editSharedWidgetData', { widget_id, public_data });
  }

  stopPoll(chat_id: number | string, message_id: number, options: TelegramParams = {}) {
    return this._call('stopPoll', { chat_id, message_id, ...options });
  }

  // ===== Ephemeral Messages (Bot API 10.2+) =====
  editEphemeralMessageText(
    chat_id: number | string,
    receiver_user_id: number,
    ephemeral_message_id: number,
    options: TelegramParams = {}
  ) {
    return this._call('editEphemeralMessageText', {
      chat_id,
      receiver_user_id,
      ephemeral_message_id,
      ...options,
    });
  }

  editEphemeralMessageMedia(
    chat_id: number | string,
    receiver_user_id: number,
    ephemeral_message_id: number,
    media: Record<string, unknown>,
    options: TelegramParams = {}
  ) {
    return this._call('editEphemeralMessageMedia', {
      chat_id,
      receiver_user_id,
      ephemeral_message_id,
      media,
      ...options,
    });
  }

  editEphemeralMessageCaption(
    chat_id: number | string,
    receiver_user_id: number,
    ephemeral_message_id: number,
    options: TelegramParams = {}
  ) {
    return this._call('editEphemeralMessageCaption', {
      chat_id,
      receiver_user_id,
      ephemeral_message_id,
      ...options,
    });
  }

  editEphemeralMessageReplyMarkup(
    chat_id: number | string,
    receiver_user_id: number,
    ephemeral_message_id: number,
    reply_markup?: unknown
  ) {
    return this._call('editEphemeralMessageReplyMarkup', {
      chat_id,
      receiver_user_id,
      ephemeral_message_id,
      reply_markup,
    });
  }

  deleteEphemeralMessage(
    chat_id: number | string,
    receiver_user_id: number,
    ephemeral_message_id: number
  ) {
    return this._call('deleteEphemeralMessage', {
      chat_id,
      receiver_user_id,
      ephemeral_message_id,
    });
  }

  deleteMessage(chat_id: number | string, message_id: number) {
    return this._call('deleteMessage', { chat_id, message_id });
  }

  deleteMessages(chat_id: number | string, message_ids: number[]) {
    return this._call('deleteMessages', { chat_id, message_ids });
  }

  // ===== Queries, Actions & Prepared/Suggested =====
  answerCallbackQuery(callback_query_id: string, options: TelegramParams = {}) {
    return this._call('answerCallbackQuery', { callback_query_id, ...options });
  }

  answerInlineQuery(
    inline_query_id: string,
    results: unknown[],
    options: TelegramParams = {}
  ) {
    return this._call('answerInlineQuery', { inline_query_id, results, ...options });
  }

  answerWebAppQuery(web_app_query_id: string, result: Record<string, unknown>) {
    return this._call('answerWebAppQuery', { web_app_query_id, result });
  }

  answerWidgetQuery(widget_query_id: string, data?: string) {
    return this._call('answerWidgetQuery', { widget_query_id, data });
  }

  answerGuestQuery(guest_query_id: string, result: Record<string, unknown>) {
    return this._call('answerGuestQuery', { guest_query_id, result });
  }

  savePreparedInlineMessage(
    user_id: number,
    result: Record<string, unknown>,
    options: TelegramParams = {}
  ) {
    return this._call('savePreparedInlineMessage', { user_id, result, ...options });
  }

  savePreparedKeyboardButton(user_id: number, button: Record<string, unknown>) {
    return this._call('savePreparedKeyboardButton', { user_id, button });
  }

  approveSuggestedPost(chat_id: number | string, message_id: number, options: TelegramParams = {}) {
    return this._call('approveSuggestedPost', { chat_id, message_id, ...options });
  }

  declineSuggestedPost(chat_id: number | string, message_id: number, options: TelegramParams = {}) {
    return this._call('declineSuggestedPost', { chat_id, message_id, ...options });
  }

  sendChatAction(chat_id: number | string, action: string, options: TelegramParams = {}) {
    return this._call('sendChatAction', { chat_id, action, ...options });
  }
}
