// tg/types.ts
// Shared TypeScript definitions for Telegram Bot API 10.5 + Mini Apps.
// Pure type definitions — zero runtime code.

/** Minimal logger interface (compatible with console). */
export interface Logger {
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
}

export interface TelegramAPIOptions {
  logger?: Logger;
  /** Override Bot API origin (e.g. local Bot API server). Defaults to https://api.telegram.org */
  apiBaseUrl?: string;
  /** Per-request timeout in ms (long-polling auto-extends beyond `timeout`). Default: 35000 */
  timeoutMs?: number;
  /** Max retries for transient network errors. Default: 3 */
  maxRetries?: number;
}

/** Generic key/value payload sent to Telegram methods. */
export type TelegramParams = Record<string, unknown>;

/** Accepted file input: URL/file_id string or binary upload (auto-switched to multipart/form-data). */
export type InputFile =
  | string
  | Blob
  | File
  | Uint8Array
  | ArrayBuffer
  | { filename: string; data: Blob | Uint8Array | ArrayBuffer; contentType?: string };

/** Shape of Telegram's raw JSON envelope. */
export interface TelegramResponseEnvelope<T = unknown> {
  ok: boolean;
  result?: T;
  error_code?: number;
  description?: string;
  parameters?: { retry_after?: number; migrate_to_chat_id?: number };
}

// ===== Users & Bot API 10.5 BotFullInfo / Settings =====

export interface User {
  id: number;
  is_bot: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  added_to_attachment_menu?: boolean;
  [key: string]: unknown;
}

/** Returned by `getMe` (split from `User` in Bot API 10.5). */
export interface BotFullInfo {
  id: number;
  is_bot: true;
  first_name: string;
  username: string;
  active_usernames?: string[];
  can_join_groups?: boolean;
  can_read_all_group_messages?: boolean;
  supports_inline_queries?: boolean;
  inline_query_placeholder?: string;
  needs_inline_query_location?: boolean;
  supports_guest_queries?: boolean;
  can_connect_to_business?: boolean;
  has_main_web_app?: boolean;
  has_topics_enabled?: boolean;
  has_topic_sidebar?: boolean;
  allows_users_to_create_topics?: boolean;
  can_manage_bots?: boolean;
  supports_join_request_queries?: boolean;
  [key: string]: unknown;
}

/** Backwards-compatible alias for `BotFullInfo`. */
export type GetMeResult = BotFullInfo;

/** Bot API 10.5 `setMySettings` payload. */
export interface BotSettings {
  supports_inline_queries?: boolean;
  inline_query_placeholder?: string;
  needs_inline_query_location?: boolean;
  inline_feedback_share_denominator?: number;
  can_join_groups?: boolean;
  can_read_all_group_messages?: boolean;
  can_connect_to_business?: boolean;
  can_manage_bots?: boolean;
  supports_guest_queries?: boolean;
  supports_join_request_queries?: boolean;
  has_topics_enabled?: boolean;
  allows_users_to_create_topics?: boolean;
  has_topic_sidebar?: boolean;
  can_communicate_with_bots?: boolean;
  callback_query_mode?: string;
  [key: string]: unknown;
}

export interface BotCommand {
  command: string;
  description: string;
  is_ephemeral?: boolean;
}

export interface BotCommandScope {
  type:
    | 'default'
    | 'all_private_chats'
    | 'all_group_chats'
    | 'all_chat_administrators'
    | 'chat'
    | 'chat_administrators'
    | 'chat_member';
  chat_id?: number | string;
  user_id?: number;
}

export type MenuButton =
  | { type: 'default' }
  | { type: 'commands' }
  | { type: 'web_app'; text: string; web_app: { url: string } };

// ===== Chats, Members, Topics =====

export interface Chat {
  id: number;
  type: 'private' | 'group' | 'supergroup' | 'channel';
  title?: string;
  username?: string;
  first_name?: string;
  last_name?: string;
  is_forum?: boolean;
  [key: string]: unknown;
}

export interface ChatPermissions {
  can_send_messages?: boolean;
  can_send_audios?: boolean;
  can_send_documents?: boolean;
  can_send_photos?: boolean;
  can_send_videos?: boolean;
  can_send_video_notes?: boolean;
  can_send_voice_notes?: boolean;
  can_send_polls?: boolean;
  can_send_other_messages?: boolean;
  can_add_web_page_previews?: boolean;
  can_change_info?: boolean;
  can_invite_users?: boolean;
  can_pin_messages?: boolean;
  can_manage_topics?: boolean;
  [key: string]: unknown;
}

export interface ChatInviteLink {
  invite_link: string;
  creator?: User;
  creates_join_request?: boolean;
  is_primary?: boolean;
  is_revoked?: boolean;
  name?: string;
  expire_date?: number;
  member_limit?: number;
  pending_join_request_count?: number;
  subscription_period?: number;
  subscription_price?: number;
  member_count?: number;
  [key: string]: unknown;
}

export interface ChatMember {
  status: 'creator' | 'administrator' | 'member' | 'restricted' | 'left' | 'kicked';
  user?: User;
  [key: string]: unknown;
}

export interface ForumTopic {
  message_thread_id: number;
  name: string;
  icon_color: number;
  icon_custom_emoji_id?: string;
}

// ===== Keyboards & Reply Markup =====

export interface WebAppInfo {
  url: string;
}

export interface CopyTextButton {
  text: string;
}

export interface DisabledButton {
  text?: string;
  [key: string]: unknown;
}

export interface InlineKeyboardButton {
  text: string;
  url?: string;
  callback_data?: string;
  web_app?: WebAppInfo;
  login_url?: { url: string; forward_text?: string; bot_username?: string; request_write_access?: boolean };
  switch_inline_query?: string;
  switch_inline_query_current_chat?: string;
  switch_inline_query_chosen_chat?: Record<string, boolean>;
  copy_text?: CopyTextButton;
  callback_game?: Record<string, never>;
  pay?: boolean;
  disabled?: boolean | DisabledButton;
  style?: 'default' | 'primary' | 'success' | 'danger' | string;
  icon_custom_emoji_id?: string;
  [key: string]: unknown;
}

export interface InlineKeyboardMarkup {
  inline_keyboard: InlineKeyboardButton[][];
  force_reply?: boolean;
}

export interface KeyboardButton {
  text: string;
  request_users?: Record<string, unknown>;
  request_chat?: Record<string, unknown>;
  request_contact?: boolean;
  request_location?: boolean;
  request_poll?: { type?: 'quiz' | 'regular' };
  web_app?: WebAppInfo;
  style?: string;
  icon_custom_emoji_id?: string;
  [key: string]: unknown;
}

export interface ReplyKeyboardMarkup {
  keyboard: KeyboardButton[][];
  is_persistent?: boolean;
  resize_keyboard?: boolean;
  one_time_keyboard?: boolean;
  input_field_placeholder?: string;
  selective?: boolean;
  force_reply?: boolean;
}

export interface ReplyKeyboardRemove {
  remove_keyboard: true;
  selective?: boolean;
}

export interface ForceReply {
  force_reply: true;
  input_field_placeholder?: string;
  selective?: boolean;
}

export type ReplyMarkup =
  | InlineKeyboardMarkup
  | ReplyKeyboardMarkup
  | ReplyKeyboardRemove
  | ForceReply;

// ===== Messages, Ephemeral, Reactions, Updates =====

export interface MessageEntity {
  type: string;
  offset: number;
  length: number;
  url?: string;
  user?: User;
  language?: string;
  custom_emoji_id?: string;
  [key: string]: unknown;
}

export interface ReplyParameters {
  message_id?: number;
  ephemeral_message_id?: number;
  chat_id?: number | string;
  allow_sending_without_reply?: boolean;
  quote?: string;
  quote_parse_mode?: string;
  quote_entities?: MessageEntity[];
  quote_position?: number;
  quote_rich_texts?: unknown[];
  [key: string]: unknown;
}

export interface EphemeralMessageParameters {
  receiver_user_id?: number;
  callback_query_id?: string;
  replace_callback_query_message?: boolean;
  [key: string]: unknown;
}

export type ReactionType =
  | { type: 'emoji'; emoji: string }
  | { type: 'custom_emoji'; custom_emoji_id: string }
  | { type: 'paid' };

export interface TelegramMessage {
  message_id: number;
  ephemeral_message_id?: number;
  message_thread_id?: number;
  date?: number;
  chat?: Chat;
  from?: User;
  receiver_user?: User;
  text?: string;
  caption?: string;
  entities?: MessageEntity[];
  forward_origin?: Record<string, unknown>;
  forward_from?: User;
  forward_from_chat?: Chat;
  document?: { file_id: string; file_unique_id?: string; file_name?: string; mime_type?: string; file_size?: number };
  photo?: Array<{ file_id: string; file_unique_id?: string; width?: number; height?: number; file_size?: number }>;
  video?: { file_id: string; file_unique_id?: string; file_name?: string; mime_type?: string; file_size?: number };
  audio?: { file_id: string; file_unique_id?: string; file_name?: string; mime_type?: string; file_size?: number };
  voice?: { file_id: string; file_unique_id?: string; mime_type?: string; file_size?: number };
  video_note?: { file_id: string; file_unique_id?: string; file_size?: number };
  animation?: { file_id: string; file_unique_id?: string; file_name?: string; mime_type?: string; file_size?: number };
  sticker?: { file_id: string; file_unique_id?: string; is_video?: boolean; is_animated?: boolean; file_size?: number };
  web_app_data?: { data: string; button_text: string };
  widget?: Record<string, unknown>;
  guest_query_id?: string;
  [key: string]: unknown;
}

export interface CallbackQuery {
  id: string;
  from: User;
  message?: TelegramMessage;
  inline_message_id?: string;
  chat_instance: string;
  data?: string;
  game_short_name?: string;
  [key: string]: unknown;
}

export interface InlineQuery {
  id: string;
  from: User;
  query: string;
  offset: string;
  chat_type?: string;
  [key: string]: unknown;
}

export interface PreCheckoutQuery {
  id: string;
  from: User;
  currency: string;
  total_amount: number;
  invoice_payload: string;
  shipping_option_id?: string;
  order_info?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface WidgetQuery {
  id: string;
  from: User;
  chat_instance?: string;
  data?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface SharedWidgetQuery {
  id: string;
  from: User;
  data?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface MessageGenerationStopped {
  chat: Chat;
  message_thread_id?: number;
  draft_id?: number;
  [key: string]: unknown;
}

export interface BotSubscriptionUpdated {
  user: User;
  [key: string]: unknown;
}

/** All 29 official update types in Telegram Bot API 10.5. */
export type AllowedUpdateType =
  | 'message'
  | 'edited_message'
  | 'channel_post'
  | 'edited_channel_post'
  | 'business_connection'
  | 'business_message'
  | 'edited_business_message'
  | 'deleted_business_messages'
  | 'guest_message'
  | 'message_reaction'
  | 'message_reaction_count'
  | 'inline_query'
  | 'chosen_inline_result'
  | 'callback_query'
  | 'widget_query'
  | 'shared_widget_query'
  | 'shipping_query'
  | 'pre_checkout_query'
  | 'purchased_paid_media'
  | 'poll'
  | 'poll_answer'
  | 'my_chat_member'
  | 'chat_member'
  | 'chat_join_request'
  | 'chat_boost'
  | 'removed_chat_boost'
  | 'managed_bot'
  | 'subscription'
  | 'stopped_message_generation';

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
  channel_post?: TelegramMessage;
  edited_channel_post?: TelegramMessage;
  business_connection?: Record<string, unknown>;
  business_message?: TelegramMessage;
  edited_business_message?: TelegramMessage;
  deleted_business_messages?: Record<string, unknown>;
  guest_message?: TelegramMessage;
  message_reaction?: Record<string, unknown>;
  message_reaction_count?: Record<string, unknown>;
  inline_query?: InlineQuery;
  chosen_inline_result?: Record<string, unknown>;
  callback_query?: CallbackQuery;
  widget_query?: WidgetQuery;
  shared_widget_query?: SharedWidgetQuery;
  shipping_query?: Record<string, unknown>;
  pre_checkout_query?: PreCheckoutQuery;
  purchased_paid_media?: Record<string, unknown>;
  poll?: Record<string, unknown>;
  poll_answer?: Record<string, unknown>;
  my_chat_member?: Record<string, unknown>;
  chat_member?: Record<string, unknown>;
  chat_join_request?: Record<string, unknown>;
  chat_boost?: Record<string, unknown>;
  removed_chat_boost?: Record<string, unknown>;
  managed_bot?: Record<string, unknown>;
  subscription?: BotSubscriptionUpdated;
  stopped_message_generation?: MessageGenerationStopped;
  [key: string]: unknown;
}

export interface WebhookInfo {
  url: string;
  has_custom_certificate: boolean;
  pending_update_count: number;
  ip_address?: string;
  last_error_date?: number;
  last_error_message?: string;
  last_synchronization_error_date?: number;
  max_connections?: number;
  allowed_updates?: string[];
}

// ===== Files =====

export interface FileInfo {
  type: string;
  file_id: string;
  file_unique_id?: string | null;
  file_size?: number | null;
  file_name?: string | null;
  mime_type?: string | null;
  message_id: number;
}

export interface FileInfoWithDownload extends FileInfo {
  file_path?: string | null;
  download_url?: string | null;
}

export interface GetFileResult {
  file_id: string;
  file_unique_id: string;
  file_size?: number;
  file_path?: string;
}

// ===== Payments, Stars & Gifts =====

export interface LabeledPrice {
  label: string;
  amount: number;
}

export interface StarAmount {
  amount: number;
  nanostar_amount?: number;
}

export interface StarTransaction {
  id: string;
  amount: number;
  nanostar_amount?: number;
  date: number;
  source?: Record<string, unknown>;
  receiver?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface StarTransactions {
  transactions: StarTransaction[];
}

export interface Gift {
  id: string;
  sticker: Record<string, unknown>;
  star_count: number;
  upgrade_star_count?: number;
  total_count?: number;
  remaining_count?: number;
  [key: string]: unknown;
}

export interface Gifts {
  gifts: Gift[];
}

// ===== Mini Apps (`initData` Validation) =====

export interface WebAppUser {
  id: number;
  is_bot?: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  added_to_attachment_menu?: boolean;
  allows_write_to_pm?: boolean;
  photo_url?: string;
}

export interface WebAppChat {
  id: number;
  type: 'group' | 'supergroup' | 'channel';
  title: string;
  username?: string;
  photo_url?: string;
}

export interface ValidatedInitData {
  auth_date: number;
  query_id?: string;
  user?: WebAppUser;
  receiver?: WebAppUser;
  chat?: WebAppChat;
  chat_type?: string;
  chat_instance?: string;
  start_param?: string;
  chat_join_request_query_id?: string;
  can_send_after?: number;
  hash?: string;
  signature?: string;
  raw: string;
  params: Record<string, string>;
}

// ===== Rich Messages (Telegram Bot API 10.1 – 10.5 Official Spec) =====

export interface RichTextBold { type: 'bold'; text: RichText }
export interface RichTextItalic { type: 'italic'; text: RichText }
export interface RichTextUnderline { type: 'underline'; text: RichText }
export interface RichTextStrikethrough { type: 'strikethrough'; text: RichText }
export interface RichTextSpoiler { type: 'spoiler'; text: RichText }
export interface RichTextSubscript { type: 'subscript'; text: RichText }
export interface RichTextSuperscript { type: 'superscript'; text: RichText }
export interface RichTextMarked { type: 'marked'; text: RichText }
export interface RichTextCode { type: 'code'; text: RichText }
export interface RichTextDateTime {
  type: 'date_time';
  text: RichText;
  unix_time: number;
  date_time_format?: string;
}
export interface RichTextTextMention { type: 'text_mention'; text: RichText; user: User }
export interface RichTextCustomEmoji {
  type: 'custom_emoji';
  custom_emoji_id: string;
  alternative_text: string;
}
export interface RichTextMathematicalExpression { type: 'mathematical_expression'; expression: string }
export interface RichTextUrl { type: 'url'; text: RichText; url: string }
export interface RichTextEmailAddress { type: 'email_address'; text: RichText; email_address: string }
export interface RichTextPhoneNumber { type: 'phone_number'; text: RichText; phone_number: string }
export interface RichTextBankCardNumber { type: 'bank_card_number'; text: RichText; bank_card_number: string }
export interface RichTextTonAddress { type: 'ton_address'; text: RichText; address: string }
export interface RichTextMention { type: 'mention'; text: RichText; username: string }
export interface RichTextHashtag { type: 'hashtag'; text: RichText; hashtag: string }
export interface RichTextCashtag { type: 'cashtag'; text: RichText; cashtag: string }
export interface RichTextBotCommand { type: 'bot_command'; text: RichText; bot_command: string }
export interface RichTextAnchor { type: 'anchor'; name: string }
export interface RichTextAnchorLink { type: 'anchor_link'; text: RichText; anchor_name: string }
export interface RichTextReference { type: 'reference'; text: RichText; name: string }
export interface RichTextReferenceLink { type: 'reference_link'; text: RichText; reference_name: string }
export interface RichTextButtonInline { type: 'button'; button: RichMessageButton }

export type RichText =
  | string
  | RichText[]
  | RichTextBold
  | RichTextItalic
  | RichTextUnderline
  | RichTextStrikethrough
  | RichTextSpoiler
  | RichTextDateTime
  | RichTextTextMention
  | RichTextSubscript
  | RichTextSuperscript
  | RichTextMarked
  | RichTextCode
  | RichTextCustomEmoji
  | RichTextMathematicalExpression
  | RichTextUrl
  | RichTextEmailAddress
  | RichTextPhoneNumber
  | RichTextBankCardNumber
  | RichTextTonAddress
  | RichTextMention
  | RichTextHashtag
  | RichTextCashtag
  | RichTextBotCommand
  | RichTextButtonInline
  | RichTextAnchor
  | RichTextAnchorLink
  | RichTextReference
  | RichTextReferenceLink;

export interface RichMessageButton {
  text: RichText;
  style?: 'primary' | 'success' | 'danger' | 'link';
  url?: string;
  callback_data?: string;
  web_app?: WebAppInfo;
  login_url?: { url: string; forward_text?: string; bot_username?: string; request_write_access?: boolean };
  switch_inline_query?: string;
  switch_inline_query_current_chat?: string;
  switch_inline_query_chosen_chat?: Record<string, boolean>;
  copy_text?: CopyTextButton;
  disabled?: DisabledButton;
}

/** Backwards-compatible alias for `RichMessageButton`. */
export type RichTextButton = RichMessageButton;

export interface RichBlockCaption {
  text: RichText;
  credit?: RichText;
}

export interface RichBlockTableCell {
  text?: RichText;
  is_header?: true;
  colspan?: number;
  rowspan?: number;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'middle' | 'bottom';
}

/** Backwards-compatible alias for `RichBlockTableCell`. */
export type RichTableCell = RichBlockTableCell;

export interface InputRichBlockListItem {
  blocks: InputRichBlock[];
  has_checkbox?: true;
  is_checked?: true;
  value?: number;
  type?: 'a' | 'A' | 'i' | 'I' | '1';
}

/** Backwards-compatible alias for `InputRichBlockListItem`. */
export type RichBlockListItem = InputRichBlockListItem;

export interface RichBlockParagraph {
  type: 'paragraph';
  text: RichText;
}

export interface RichBlockSectionHeading {
  type: 'heading';
  text: RichText;
  size: 1 | 2 | 3 | 4 | 5 | 6;
}

export interface RichBlockPreformatted {
  type: 'pre';
  text: RichText;
  language?: string;
}

export interface RichBlockFooter {
  type: 'footer';
  text: RichText;
}

export interface RichBlockDivider {
  type: 'divider';
}

export interface RichBlockMathematicalExpression {
  type: 'mathematical_expression';
  expression: string;
}

export interface RichBlockAnchor {
  type: 'anchor';
  name: string;
}

export interface RichBlockList {
  type: 'list';
  items: InputRichBlockListItem[];
}

export interface RichBlockBlockQuotation {
  type: 'blockquote';
  blocks: InputRichBlock[];
  credit?: RichText;
}

export interface RichBlockExpandableBlockquote {
  type: 'expandable_blockquote';
  blocks: InputRichBlock[];
  credit?: RichText;
}

export interface RichBlockPullQuotation {
  type: 'pullquote';
  text: RichText;
  credit?: RichText;
}

export type RichBlockQuotation = RichBlockBlockQuotation | RichBlockPullQuotation;

export interface RichBlockCollage {
  type: 'collage';
  blocks: InputRichBlock[];
  caption?: RichBlockCaption;
}

export interface RichBlockSlideshow {
  type: 'slideshow';
  blocks: InputRichBlock[];
  caption?: RichBlockCaption;
}

export type RichBlockMediaCollection = RichBlockCollage | RichBlockSlideshow;

export interface RichBlockTable {
  type: 'table';
  cells: RichBlockTableCell[][];
  is_bordered?: true;
  is_striped?: true;
  is_compact?: true;
  caption?: RichText;
}

export interface RichBlockDetails {
  type: 'details';
  summary: RichText;
  blocks: InputRichBlock[];
  is_open?: true;
}

export interface RichBlockMap {
  type: 'map';
  location: { latitude: number; longitude: number };
  zoom?: number;
  width?: number;
  height?: number;
  caption?: RichBlockCaption;
}

export interface RichBlockButtons {
  type: 'buttons';
  buttons: RichMessageButton[];
  align?: 'left' | 'center' | 'right';
}

export interface RichBlockPhoto {
  type: 'photo';
  photo: { type: 'photo'; media: string; has_spoiler?: boolean };
  caption?: RichBlockCaption;
}

export interface RichBlockVideo {
  type: 'video';
  video: { type: 'video'; media: string; has_spoiler?: boolean };
  caption?: RichBlockCaption;
}

export interface RichBlockAnimation {
  type: 'animation';
  animation: { type: 'animation'; media: string; has_spoiler?: boolean };
  caption?: RichBlockCaption;
}

export interface RichBlockAudio {
  type: 'audio';
  audio: { type: 'audio'; media: string };
  caption?: RichBlockCaption;
}

export interface RichBlockVoiceNote {
  type: 'voice_note';
  voice_note: { type: 'voice_note'; media: string; duration?: number };
  caption?: RichBlockCaption;
}

export interface RichBlockDocument {
  type: 'document';
  document: { type: 'document'; media: string };
  caption?: RichBlockCaption;
}

export type RichBlockSingleMedia =
  | RichBlockAnimation
  | RichBlockAudio
  | RichBlockVideo
  | RichBlockVoiceNote
  | RichBlockDocument;

/** Only valid inside `sendRichMessageDraft`. */
export interface RichBlockThinking {
  type: 'thinking';
  text: RichText;
}

export type InputRichBlock =
  | RichBlockParagraph
  | RichBlockSectionHeading
  | RichBlockPreformatted
  | RichBlockFooter
  | RichBlockDivider
  | RichBlockMathematicalExpression
  | RichBlockAnchor
  | RichBlockList
  | RichBlockBlockQuotation
  | RichBlockExpandableBlockquote
  | RichBlockPullQuotation
  | RichBlockCollage
  | RichBlockSlideshow
  | RichBlockTable
  | RichBlockDetails
  | RichBlockMap
  | RichBlockButtons
  | RichBlockPhoto
  | RichBlockVideo
  | RichBlockAnimation
  | RichBlockAudio
  | RichBlockVoiceNote
  | RichBlockDocument
  | RichBlockThinking;

export interface InputRichMessageMedia {
  /** 1-64 chars `[A-Za-z0-9_-]` referenced via `tg://<kind>?id=<id>`. */
  id: string;
  media: Record<string, unknown>;
}

export interface InputRichMessage {
  blocks?: InputRichBlock[];
  html?: string;
  markdown?: string;
  media?: InputRichMessageMedia[];
  is_rtl?: boolean;
  skip_entity_detection?: boolean;
}
