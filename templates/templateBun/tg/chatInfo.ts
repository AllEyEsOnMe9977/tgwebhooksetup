// tg/chatInfo.ts
// Bot identity/settings (Bot API 10.5), commands, menu button, chat moderation,
// invite links, join requests, forum/private topics, business & managed bots.

import { TelegramHttpClient } from './httpClient';
import type {
  BotCommand,
  BotCommandScope,
  BotFullInfo,
  BotSettings,
  ChatInviteLink,
  ChatMember,
  ChatPermissions,
  ForumTopic,
  MenuButton,
  TelegramParams,
} from './types';

export class TelegramChatInfo extends TelegramHttpClient {
  private _meCache?: BotFullInfo;

  // ===== Bot Identity & Settings (Bot API 10.5) =====
  getMe(): Promise<BotFullInfo> {
    return this._call<BotFullInfo>('getMe', {}, false);
  }

  async getBotUsername(): Promise<string> {
    if (!this._meCache) {
      this._meCache = await this.getMe();
    }
    return this._meCache.username;
  }

  /** Programmatically update bot settings (Bot API 10.5). */
  setMySettings(settings: BotSettings) {
    return this._call<boolean>('setMySettings', settings);
  }

  setMyCommands(
    commands: BotCommand[],
    options: { scope?: BotCommandScope; language_code?: string } = {}
  ) {
    return this._call<boolean>('setMyCommands', { commands, ...options });
  }

  getMyCommands(options: { scope?: BotCommandScope; language_code?: string } = {}) {
    return this._call<BotCommand[]>('getMyCommands', options, false);
  }

  deleteMyCommands(options: { scope?: BotCommandScope; language_code?: string } = {}) {
    return this._call<boolean>('deleteMyCommands', options);
  }

  setMyName(name?: string, language_code?: string) {
    return this._call<boolean>('setMyName', { name, language_code });
  }

  getMyName(language_code?: string) {
    return this._call<{ name: string }>('getMyName', { language_code }, false);
  }

  setMyDescription(description?: string, language_code?: string) {
    return this._call<boolean>('setMyDescription', { description, language_code });
  }

  getMyDescription(language_code?: string) {
    return this._call<{ description: string }>('getMyDescription', { language_code }, false);
  }

  setMyShortDescription(short_description?: string, language_code?: string) {
    return this._call<boolean>('setMyShortDescription', { short_description, language_code });
  }

  getMyShortDescription(language_code?: string) {
    return this._call<{ short_description: string }>(
      'getMyShortDescription',
      { language_code },
      false
    );
  }

  setMyProfilePhoto(photo: Record<string, unknown>) {
    return this._call<boolean>('setMyProfilePhoto', { photo });
  }

  removeMyProfilePhoto() {
    return this._call<boolean>('removeMyProfilePhoto');
  }

  setChatMenuButton(options: { chat_id?: number; menu_button?: MenuButton } = {}) {
    return this._call<boolean>('setChatMenuButton', options);
  }

  getChatMenuButton(chat_id?: number) {
    return this._call<MenuButton>('getChatMenuButton', { chat_id }, false);
  }

  setMyDefaultAdministratorRights(options: TelegramParams = {}) {
    return this._call<boolean>('setMyDefaultAdministratorRights', options);
  }

  getMyDefaultAdministratorRights(for_channels?: boolean) {
    return this._call('getMyDefaultAdministratorRights', { for_channels }, false);
  }

  // ===== Chat Info & Moderation =====
  getChat(chat_id: number | string) {
    return this._call('getChat', { chat_id }, false);
  }

  getChatAdministrators(chat_id: number | string) {
    return this._call<ChatMember[]>('getChatAdministrators', { chat_id }, false);
  }

  getChatMember(chat_id: number | string, user_id: number): Promise<ChatMember> {
    return this._call<ChatMember>('getChatMember', { chat_id, user_id }, false);
  }

  getChatMemberCount(chat_id: number | string) {
    return this._call<number>('getChatMemberCount', { chat_id }, false);
  }

  /** Backwards-compatible alias for `getChatMemberCount`. */
  getChatMembersCount(chat_id: number | string) {
    return this.getChatMemberCount(chat_id);
  }

  async isUserInChat(chat_id: number | string, user_id: number): Promise<boolean> {
    try {
      const member = await this.getChatMember(chat_id, user_id);
      return !['left', 'kicked'].includes(member.status);
    } catch (err) {
      this.logger.warn('[isUserInChat] Error:', err);
      return false;
    }
  }

  banChatMember(chat_id: number | string, user_id: number, options: TelegramParams = {}) {
    return this._call<boolean>('banChatMember', { chat_id, user_id, ...options });
  }

  unbanChatMember(chat_id: number | string, user_id: number, options: TelegramParams = {}) {
    return this._call<boolean>('unbanChatMember', { chat_id, user_id, ...options });
  }

  restrictChatMember(
    chat_id: number | string,
    user_id: number,
    permissions: ChatPermissions,
    options: TelegramParams = {}
  ) {
    return this._call<boolean>('restrictChatMember', { chat_id, user_id, permissions, ...options });
  }

  promoteChatMember(chat_id: number | string, user_id: number, options: TelegramParams = {}) {
    return this._call<boolean>('promoteChatMember', { chat_id, user_id, ...options });
  }

  setChatAdministratorCustomTitle(
    chat_id: number | string,
    user_id: number,
    custom_title: string
  ) {
    return this._call<boolean>('setChatAdministratorCustomTitle', {
      chat_id,
      user_id,
      custom_title,
    });
  }

  setChatMemberTag(chat_id: number | string, user_id: number, tag?: string) {
    return this._call<boolean>('setChatMemberTag', { chat_id, user_id, tag });
  }

  banChatSenderChat(chat_id: number | string, sender_chat_id: number) {
    return this._call<boolean>('banChatSenderChat', { chat_id, sender_chat_id });
  }

  unbanChatSenderChat(chat_id: number | string, sender_chat_id: number) {
    return this._call<boolean>('unbanChatSenderChat', { chat_id, sender_chat_id });
  }

  setChatPermissions(
    chat_id: number | string,
    permissions: ChatPermissions,
    use_independent_chat_permissions?: boolean
  ) {
    return this._call<boolean>('setChatPermissions', {
      chat_id,
      permissions,
      use_independent_chat_permissions,
    });
  }

  setChatTitle(chat_id: number | string, title: string) {
    return this._call<boolean>('setChatTitle', { chat_id, title });
  }

  setChatDescription(chat_id: number | string, description?: string) {
    return this._call<boolean>('setChatDescription', { chat_id, description });
  }

  setChatPhoto(chat_id: number | string, photo: unknown) {
    return this._call<boolean>('setChatPhoto', { chat_id, photo });
  }

  deleteChatPhoto(chat_id: number | string) {
    return this._call<boolean>('deleteChatPhoto', { chat_id });
  }

  pinChatMessage(chat_id: number | string, message_id: number, options: TelegramParams = {}) {
    return this._call<boolean>('pinChatMessage', { chat_id, message_id, ...options });
  }

  unpinChatMessage(chat_id: number | string, message_id?: number, business_connection_id?: string) {
    return this._call<boolean>('unpinChatMessage', {
      chat_id,
      message_id,
      business_connection_id,
    });
  }

  unpinAllChatMessages(chat_id: number | string) {
    return this._call<boolean>('unpinAllChatMessages', { chat_id });
  }

  leaveChat(chat_id: number | string) {
    return this._call<boolean>('leaveChat', { chat_id });
  }

  // ===== Invite Links & Join Requests =====
  exportChatInviteLink(chat_id: number | string) {
    return this._call<string>('exportChatInviteLink', { chat_id });
  }

  createChatInviteLink(chat_id: number | string, options: TelegramParams = {}) {
    return this._call<ChatInviteLink>('createChatInviteLink', { chat_id, ...options });
  }

  editChatInviteLink(
    chat_id: number | string,
    invite_link: string,
    options: {
      name?: string;
      expire_date?: number;
      member_limit?: number;
      creates_join_request?: boolean;
    } = {}
  ) {
    return this._call<ChatInviteLink>('editChatInviteLink', { chat_id, invite_link, ...options });
  }

  revokeChatInviteLink(chat_id: number | string, invite_link: string) {
    return this._call<ChatInviteLink>('revokeChatInviteLink', { chat_id, invite_link });
  }

  createChatSubscriptionInviteLink(
    chat_id: number | string,
    subscription_period: number,
    subscription_price: number,
    name?: string
  ) {
    return this._call<ChatInviteLink>('createChatSubscriptionInviteLink', {
      chat_id,
      subscription_period,
      subscription_price,
      name,
    });
  }

  editChatSubscriptionInviteLink(
    chat_id: number | string,
    invite_link: string,
    name?: string
  ) {
    return this._call<ChatInviteLink>('editChatSubscriptionInviteLink', {
      chat_id,
      invite_link,
      name,
    });
  }

  /** Legacy helper preserved for backwards compatibility. */
  getChatInviteLinks(chat_id: number | string, options: TelegramParams = {}) {
    return this._call<ChatInviteLink[]>('getChatInviteLinks', { chat_id, ...options });
  }

  async findInviteLinkStatus(
    chat_id: number | string,
    targetLink: string
  ): Promise<'revoked' | 'expired' | 'active' | 'not_found'> {
    const links = await this.getChatInviteLinks(chat_id);
    const now = Math.floor(Date.now() / 1000);
    const match = links.find(l => l.invite_link === targetLink);
    if (!match) return 'not_found';
    if (match.is_revoked) return 'revoked';
    if (match.expire_date && match.expire_date < now) return 'expired';
    if (
      match.member_limit &&
      match.member_count !== undefined &&
      match.member_count >= match.member_limit
    ) {
      return 'expired';
    }
    return 'active';
  }

  approveChatJoinRequest(chat_id: number | string, user_id: number) {
    return this._call<boolean>('approveChatJoinRequest', { chat_id, user_id });
  }

  declineChatJoinRequest(chat_id: number | string, user_id: number) {
    return this._call<boolean>('declineChatJoinRequest', { chat_id, user_id });
  }

  answerChatJoinRequestQuery(chat_join_request_query_id: string, options: TelegramParams = {}) {
    return this._call('answerChatJoinRequestQuery', { chat_join_request_query_id, ...options });
  }

  sendChatJoinRequestWebApp(
    chat_id: number | string,
    user_id: number,
    options: TelegramParams = {}
  ) {
    return this._call('sendChatJoinRequestWebApp', { chat_id, user_id, ...options });
  }

  // ===== Forum & Private-Chat Topics =====
  getForumTopicIconStickers() {
    return this._call('getForumTopicIconStickers', {}, false);
  }

  createForumTopic(chat_id: number | string, name: string, options: TelegramParams = {}) {
    return this._call<ForumTopic>('createForumTopic', { chat_id, name, ...options });
  }

  editForumTopic(
    chat_id: number | string,
    message_thread_id: number,
    options: TelegramParams = {}
  ) {
    return this._call<boolean>('editForumTopic', { chat_id, message_thread_id, ...options });
  }

  closeForumTopic(chat_id: number | string, message_thread_id: number) {
    return this._call<boolean>('closeForumTopic', { chat_id, message_thread_id });
  }

  reopenForumTopic(chat_id: number | string, message_thread_id: number) {
    return this._call<boolean>('reopenForumTopic', { chat_id, message_thread_id });
  }

  deleteForumTopic(chat_id: number | string, message_thread_id: number) {
    return this._call<boolean>('deleteForumTopic', { chat_id, message_thread_id });
  }

  unpinAllForumTopicMessages(chat_id: number | string, message_thread_id: number) {
    return this._call<boolean>('unpinAllForumTopicMessages', { chat_id, message_thread_id });
  }

  editGeneralForumTopic(chat_id: number | string, name: string) {
    return this._call<boolean>('editGeneralForumTopic', { chat_id, name });
  }

  closeGeneralForumTopic(chat_id: number | string) {
    return this._call<boolean>('closeGeneralForumTopic', { chat_id });
  }

  reopenGeneralForumTopic(chat_id: number | string) {
    return this._call<boolean>('reopenGeneralForumTopic', { chat_id });
  }

  hideGeneralForumTopic(chat_id: number | string) {
    return this._call<boolean>('hideGeneralForumTopic', { chat_id });
  }

  unhideGeneralForumTopic(chat_id: number | string) {
    return this._call<boolean>('unhideGeneralForumTopic', { chat_id });
  }

  unpinAllGeneralForumTopicMessages(chat_id: number | string) {
    return this._call<boolean>('unpinAllGeneralForumTopicMessages', { chat_id });
  }

  // ===== Users, Boosts, Business & Managed Bots =====
  getUserProfilePhotos(user_id: number, options: TelegramParams = {}) {
    return this._call('getUserProfilePhotos', { user_id, ...options }, false);
  }

  getUserProfileAudios(user_id: number, options: TelegramParams = {}) {
    return this._call('getUserProfileAudios', { user_id, ...options }, false);
  }

  setUserEmojiStatus(
    user_id: number,
    options: { emoji_status_custom_emoji_id?: string; emoji_status_expiration_date?: number } = {}
  ) {
    return this._call<boolean>('setUserEmojiStatus', { user_id, ...options });
  }

  getUserChatBoosts(chat_id: number | string, user_id: number) {
    return this._call('getUserChatBoosts', { chat_id, user_id }, false);
  }

  getBusinessConnection(business_connection_id: string) {
    return this._call('getBusinessConnection', { business_connection_id }, false);
  }

  readBusinessMessage(business_connection_id: string, chat_id: number, message_id: number) {
    return this._call<boolean>('readBusinessMessage', {
      business_connection_id,
      chat_id,
      message_id,
    });
  }

  deleteBusinessMessages(business_connection_id: string, message_ids: number[]) {
    return this._call<boolean>('deleteBusinessMessages', { business_connection_id, message_ids });
  }

  getManagedBotToken(user_id: number) {
    return this._call<string>('getManagedBotToken', { user_id });
  }

  replaceManagedBotToken(user_id: number) {
    return this._call<string>('replaceManagedBotToken', { user_id });
  }

  getManagedBotAccessSettings(user_id: number) {
    return this._call('getManagedBotAccessSettings', { user_id }, false);
  }

  setManagedBotAccessSettings(user_id: number, settings: TelegramParams = {}) {
    return this._call('setManagedBotAccessSettings', { user_id, ...settings });
  }
}
