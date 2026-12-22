# Telegram Bot API 10.5 Wrapper Reference (`tg/`)

Zero-dependency, Bun 1.5-native TypeScript wrapper copied into every project at `./tg/`.
Import everything from `./tg/tgApi`:

```ts
import {
  TelegramAPI,
  TelegramApiError,
  ALL_ALLOWED_UPDATES,
  InlineKeyboard,
  ReplyKeyboard,
  removeKeyboard,
  forceReply,
  validateInitData,
  validateInitDataThirdParty,
  extractInitDataFromRequest,
} from './tg/tgApi';
```

---

## 1. Quickstart & Error Handling

```ts
const tg = new TelegramAPI(Bun.env.TELEGRAM_BOT_TOKEN!, {
  logger: console,      // optional custom logger { info, warn, error }
  apiBaseUrl: undefined, // override for local Bot API server
  timeoutMs: 35_000,    // auto-extended for getUpdates long-polling
  maxRetries: 3,        // exponential backoff on transient network errors
});

// Verbose request/response logging: set DEBUG_TG_API=1 in .env
// Escape hatch for any future Bot API method:
const raw = await tg.call('someNewMethod', { chat_id: 123 }, true);
```

Built-in resilience (`tg/httpClient.ts`):
- **HTTP 429 & `retry_after`:** automatically sleeps (`Bun.sleep`) and retries.
- **Benign 400 swallowing:** stale `answerCallbackQuery` (`query is too old`) and no-op edits (`message is not modified`) return `true` instead of throwing.
- **Typed errors:** real API errors throw `TelegramApiError` (`errorCode`, `description`, `method`, `parameters`).
- **Auto `multipart/form-data`:** pass a `Blob`, `File`, `Bun.file(...)`, `Uint8Array`, `ArrayBuffer`, or `{ filename, data, contentType }` to any media parameter and `httpClient` switches automatically from JSON to `FormData`.

---

## 2. Messaging, Media, Editing & Queries

| Category | Methods |
| :--- | :--- |
| **Core** | `sendMessage(chat_id, text, opts)`, `forwardMessage`, `forwardMessages`, `copyMessage`, `copyMessages`, `sendChatAction` |
| **Media** | `sendPhoto`, `sendLivePhoto`, `sendVideo`, `sendAnimation`, `sendAudio`, `sendVoice`, `sendVideoNote`, `sendDocument`, `sendSticker`, `sendMediaGroup`, `sendPaidMedia(chat_id, star_count, media, opts)` |
| **Interactive** | `sendLocation`, `sendVenue`, `sendContact`, `sendPoll`, `sendChecklist`, `sendDice` |
| **Reactions** | `setMessageReaction(chat_id, message_id, '🔥' \| ['👍','❤️'] \| ReactionType[])`, `deleteMessageReaction`, `deleteAllMessageReactions` |
| **Edits & Deletes** | `editMessageText`, `editMessageCaption`, `editMessageMedia`, `editMessageReplyMarkup`, `editMessageLiveLocation`, `stopMessageLiveLocation`, `editMessageChecklist`, `stopPoll`, `deleteMessage`, `deleteMessages` |
| **Queries** | `answerCallbackQuery`, `answerInlineQuery`, `answerWebAppQuery`, `answerWidgetQuery`, `answerGuestQuery`, `savePreparedInlineMessage`, `savePreparedKeyboardButton` |
| **Suggested Posts** | `approveSuggestedPost`, `declineSuggestedPost` |

### Files (`tg/files.ts`)
- `getFile(file_id)` → `{ file_id, file_unique_id, file_size?, file_path? }`
- `getFileDownloadUrl(file_path)` → HTTPS download URL
- `downloadFile(file_path, dest)` → streams via native `Bun.write(dest, res)` (creates parent dirs)
- `downloadFileBuffer(file_path)` → `Promise<Uint8Array>`
- `extractFileInfoFromMessage(msg)` / `detectFileFromUpdate(update, resolveDownload)`
- `isForwardedMessage(msg)` / `isForwardedUpdate(update)` (supports `forward_origin` + legacy fields)

---

## 3. Rich Messages (Bot API 10.1 – 10.5)

Send structured articles, reports, and interactive cards via `tg.sendRichMessage(chat_id, rich_message, options)`.

### Official Limits
- **32,768** UTF-8 characters (including custom emoji alt text & LaTeX source)
- **500** blocks total (including nested blocks, list items, table rows, quotes, details)
- **16** nesting levels
- **50** media attachments total
- **20** columns max in a table

### `InputRichMessage` Modes (provide exactly one of `html`, `markdown`, `blocks`)
```ts
await tg.sendRichMessage(chatId, {
  html: '<h1>Title</h1><p><b>Bold</b>, <tg-spoiler>secret</tg-spoiler>, <tg-math>E=mc^2</tg-math></p>',
  is_rtl: false,                 // optional right-to-left layout
  skip_entity_detection: false,  // optional disable auto URL/@/# detection
  media: [                       // optional reusable file_id or upload refs
    { id: 'hero', media: { type: 'photo', media: fileId } },
  ],
});
```

### All 24 Official `InputRichBlock` Types
| Block `type` | HTML Tag | Key Fields |
| :--- | :--- | :--- |
| `heading` | `<h1>`–`<h6>` | `text`, `size: 1..6` |
| `paragraph` | `<p>` | `text` (`RichText`) |
| `pre` | `<pre><code class="language-...">` | `text`, `language?` |
| `mathematical_expression` | `<tg-math-block>` | `expression` (LaTeX) |
| `divider` | `<hr/>` | — |
| `footer` | `<footer>` | `text` |
| `anchor` | `<a name="..."></a>` | `name` |
| `blockquote` | `<blockquote>` | `blocks[]`, `credit?` |
| `expandable_blockquote` | `<blockquote expandable>` | `blocks[]`, `credit?` |
| `pullquote` | `<aside>` | `text`, `credit?` |
| `details` | `<details [open]><summary>` | `summary`, `blocks[]`, `is_open?` |
| `list` | `<ul>`, `<ol>`, checkbox `<li>` | `items[]` (`blocks`, `has_checkbox?`, `is_checked?`, `value?`, `type?`) |
| `table` | `<table [bordered striped compact]>` | `cells[][]` (`text?`, `is_header?`, `colspan?`, `rowspan?`, `align?`, `valign?`), `caption?` |
| `buttons` | `<tg-button-row [align]>` | `buttons[]` (1–8; `style`: `primary\|success\|danger\|link`; `url\|callback_data\|web_app\|login_url\|switch_inline_query*\|copy_text\|disabled`) |
| `photo` | `<img src="..."/>` | `photo`, `caption?` (`{ text, credit? }`), `tg-spoiler` |
| `video` | `<video src="..."></video>` | `video`, `caption?`, `tg-spoiler` |
| `animation` | `<video src="..."></video>` | `animation`, `caption?`, `tg-spoiler` |
| `audio` | `<audio src="..."></audio>` | `audio`, `caption?` |
| `voice_note` | `<audio src="..."></audio>` | `voice_note`, `caption?` |
| `document` | `<tg-document src="..."></tg-document>` | `document`, `caption?` |
| `collage` | `<tg-collage>` | `blocks[]`, `caption?` |
| `slideshow` | `<tg-slideshow>` | `blocks[]`, `caption?` |
| `map` | `<tg-map lat="" long="" zoom=""/>` | `location`, `zoom?` (0–24), `width?`, `height?`, `caption?` |
| `thinking` | `<tg-thinking>` | `text` (**`sendRichMessageDraft` only**) |

### Streaming Drafts (AI & Live Previews)
```ts
const draftId = Math.floor(Date.now() % 1_000_000_000) + 1;
await tg.sendRichMessageDraft(chatId, draftId, {
  html: '<tg-thinking>Thinking...</tg-thinking>',
}, { can_stop: true, keep_on_stop: false });
// Always follow up with sendRichMessage() to persist (drafts expire in ~30s).
await tg.sendRichMessage(chatId, { markdown: '# Final Answer\nDone!' });

// Plain text streaming:
await tg.sendMessageDraft(chatId, draftId, 'Streaming...', { can_stop: true });
```

### Ephemeral Messages & HTML Widgets
- **Ephemeral replies** (visible only to one user): pass `ephemeral_message_parameters: { receiver_user_id, callback_query_id, replace_callback_query_message }` to `sendMessage`/`sendRichMessage`/media methods. Manage with `editEphemeralMessageText`, `editEphemeralMessageMedia`, `editEphemeralMessageCaption`, `editEphemeralMessageReplyMarkup`, `deleteEphemeralMessage`.
- **HTML Widgets (Bot API 10.4+):** `sendWidget`, `sendSharedWidget`, `answerWidgetQuery`, `editMessageWidgetData`, `editSharedWidgetData`.

---

## 4. Bot Settings, Chats, Topics, Business & Managed Bots (`tg/chatInfo.ts`)

- **Bot identity & settings:** `getMe()` → `BotFullInfo`, `getBotUsername()` (cached), `setMySettings(settings)` (Bot API 10.5), `setMyCommands` / `getMyCommands` / `deleteMyCommands`, `setMyName`, `setMyDescription`, `setMyShortDescription`, `setMyProfilePhoto`, `removeMyProfilePhoto`, `setChatMenuButton`, `getChatMenuButton`, `setMyDefaultAdministratorRights`.
- **Moderation & chat metadata:** `getChat`, `getChatAdministrators`, `getChatMember`, `getChatMemberCount`, `isUserInChat`, `banChatMember`, `unbanChatMember`, `restrictChatMember`, `promoteChatMember`, `setChatAdministratorCustomTitle`, `setChatMemberTag`, `banChatSenderChat`, `unbanChatSenderChat`, `setChatPermissions`, `setChatTitle`, `setChatDescription`, `setChatPhoto`, `deleteChatPhoto`, `pinChatMessage`, `unpinChatMessage`, `unpinAllChatMessages`, `leaveChat`.
- **Invite links & join requests:** `exportChatInviteLink`, `createChatInviteLink`, `editChatInviteLink`, `revokeChatInviteLink`, `createChatSubscriptionInviteLink`, `editChatSubscriptionInviteLink`, `approveChatJoinRequest`, `declineChatJoinRequest`, `answerChatJoinRequestQuery`, `sendChatJoinRequestWebApp`.
- **Forum & private-chat topics:** `getForumTopicIconStickers`, `createForumTopic`, `editForumTopic`, `closeForumTopic`, `reopenForumTopic`, `deleteForumTopic`, `unpinAllForumTopicMessages`, `edit/close/reopen/hide/unhideGeneralForumTopic`.
- **Users, boosts, business & managed bots:** `getUserProfilePhotos`, `getUserProfileAudios`, `setUserEmojiStatus`, `getUserChatBoosts`, `getBusinessConnection`, `readBusinessMessage`, `deleteBusinessMessages`, `getManagedBotToken`, `replaceManagedBotToken`, `getManagedBotAccessSettings`, `setManagedBotAccessSettings`.

---

## 5. Payments, Telegram Stars (`XTR`) & Gifts (`tg/payments.ts`)

- **Checkout:** `sendInvoice` (set `currency: 'XTR'`, `provider_token: ''` for Stars), `createInvoiceLink`, `answerShippingQuery`, `answerPreCheckoutQuery`.
- **Stars:** `getMyStarBalance`, `getStarTransactions`, `refundStarPayment`, `editUserStarSubscription`.
- **Gifts:** `getAvailableGifts`, `sendGift`, `giftPremiumSubscription`, `getUserGifts`, `getChatGifts`, `getUniqueGift`, `convertGiftToStars`, `upgradeGift`, `transferGift`.

---

## 6. Webhooks & Updates (`tg/webhook.ts`)

`ALL_ALLOWED_UPDATES` contains all **29 official Bot API 10.5 update types**:
`message`, `edited_message`, `channel_post`, `edited_channel_post`, `business_connection`, `business_message`, `edited_business_message`, `deleted_business_messages`, `guest_message`, `message_reaction`, `message_reaction_count`, `inline_query`, `chosen_inline_result`, `callback_query`, `widget_query`, `shared_widget_query`, `shipping_query`, `pre_checkout_query`, `purchased_paid_media`, `poll`, `poll_answer`, `my_chat_member`, `chat_member`, `chat_join_request`, `chat_boost`, `removed_chat_boost`, `managed_bot`, `subscription`, `stopped_message_generation`.

Methods: `setWebhook(url, opts)`, `getWebhookInfo()`, `deleteWebhook(opts)`, `getUpdates(opts)` (POST JSON), `logOut()`, `close()`.

---

## 7. Keyboard Builders (`tg/keyboards.ts`)

```ts
const inline = new InlineKeyboard()
  .webApp('Open Studio', 'https://example.com/app/')
  .row()
  .text('Confirm', 'ok', { style: 'success' })
  .copyText('Copy Code', 'PROMO2026')
  .url('Docs', 'https://core.telegram.org/bots/api')
  .build();

const reply = new ReplyKeyboard()
  .contact('Share Phone')
  .location('Share Location')
  .build();
```

---

## 8. Mini App `initData` Crypto (`tg/miniapp.ts`)

```ts
const raw = extractInitDataFromRequest(req); // Authorization: tma ..., X-Telegram-Init-Data, or ?initData=
const verified = raw ? validateInitData(raw, config.botToken, { maxAgeSec: 86_400 }) : null;
if (!verified?.user) return Response.json({ ok: false }, { status: 401 });

// Third-party verification (no bot token needed — uses Telegram Ed25519 public key):
const thirdParty = await validateInitDataThirdParty(raw!, botId, { testEnv: false });
```
