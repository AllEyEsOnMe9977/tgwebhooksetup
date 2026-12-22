---
name: tg-bot-factory
description: >-
  High-speed, zero-bloat AI engineering pipeline for building production Telegram
  Bots and Telegram Mini Apps (personal, marketing/broadcast, channel publisher,
  e-commerce/Telegram Stars, AI streaming, community/CRM) on Bun 1.5 + Telegram
  Bot API 10.5 using tgwebhooksetup. Load FIRST whenever asked to build, design,
  scaffold, extend, or optimize any Telegram bot or Mini App for the user or
  their clients.
---

# `tg-bot-factory` — Fast Telegram Bot & Mini App Creation Pipeline

> **Stack:** Bun 1.5 (`Bun.env`, `Bun.serve()`, `bun:sqlite`, `Bun.SQL`, `Bun.write()`, `bun check`, `bun test`) · Telegram Bot API 10.5 (`tg/tgApi.ts`) · Hardened `systemd` · Nginx + Certbot TLS
> **Provisioner Repo:** `/opt/tgwebhooksetup` (on server) · `https://github.com/AllEyEsOnMe9977/tgwebhooksetup`
> **Generated Project Docs:** Read `<project>/AGENTS.md`, `<project>/docs/TG_API.md`, and `<project>/docs/MINIAPP.md` first — zero guessing.

---

## Phase 0 — 1-Turn Blueprint Matrix (Pick Defaults Fast)

Pick the closest archetype and move straight to Phase 1 unless the user left out a **bot token** or **domain**:

| Client Archetype | Mode | DB | Mini App | Key Bot API 10.5 Features |
| :--- | :--- | :--- | :--- | :--- |
| **Marketing / Channel Broadcast & Lead Funnel** | `webhook` | `sqlite` (or `mariadb` for high-volume) | Yes (campaigns / analytics / lead form) | `my_chat_member`, `sendRichMessage` + `<tg-button-row>`, `/start ref_<id>` attribution, 429-safe batch pacing |
| **E-Commerce / Digital Goods / Subscriptions** | `webhook` | `mariadb` (`Bun.SQL`) or `sqlite` | Yes (catalog & cart w/ HMAC `initData`) | `sendInvoice` / `createInvoiceLink` (`XTR` Stars or fiat), `pre_checkout_query`, `refundStarPayment`, `editUserStarSubscription` |
| **AI Assistant / Chatbot / Tutor** | `webhook` | `sqlite` or `mariadb` | Optional (settings / history) | `sendMessageDraft` / `sendRichMessageDraft` + `<tg-thinking>`, `can_stop`, `stopped_message_generation`, private topics via `setMySettings` |
| **Rich Content / Editorial Publisher** | `webhook` | `sqlite` (WAL) | Yes (visual block composer + media lib) | All 24 `InputRichBlock` types, `is_rtl`, `tg://photo\|video\|audio\|document?id=...` `file_id` reuse, `<tg-collage>` / `<tg-slideshow>` / `<tg-map>` |
| **Personal Utility / Automation / Alerts** | `polling` or `webhook` | `none` or `sqlite` | Optional | Owner-only middleware, Ephemeral Messages, auto `FormData` upload, `Bun.write` download |
| **Community / Group Moderation / CRM** | `webhook` | `sqlite` or `mariadb` | Optional (dashboard) | `ban/restrict/promoteChatMember`, `chat_join_request`, `approveChatJoinRequest`, `createChatInviteLink`, forum topics |

---

## Phase 1 — Inspect Fleet & Provision in One Shot

```bash
# 1. Inspect existing bots & avoid port/path collisions
sudo bash /opt/tgwebhooksetup/bun-webhook-setup.sh --list

# 2. Provision webhook + Mini App + SQLite (or swap --db mariadb / --mode polling / --no-miniapp)
sudo bash /opt/tgwebhooksetup/bun-webhook-setup.sh --non-interactive \
  --token "<BOT_TOKEN>" \
  --mode webhook \
  --project "<slug>" \
  --domain "https://<domain>" \
  --miniapp \
  --miniapp-path "/<slug>" \
  --miniapp-title "<Display Title>" \
  --menu-button \
  --owners "<owner_chat_id>" \
  --opt \
  --tg-ips n \
  --db sqlite
```

Built-in installer guarantees (no manual work needed):
- Verifies bot token live via `getMe` before touching Nginx/DB/systemd.
- Skips `apt-get update` if packages are already installed.
- Auto-picks a free `127.0.0.1` port (`Bun.listen`), generates secret UUID, checks Nginx path collisions, handles Certbot-style & custom HTTPS configs safely, and verifies `/health` after starting `systemd`.
- Scaffolds `AGENTS.md`, `docs/TG_API.md`, `docs/MINIAPP.md`, `scripts/webhook-manage.ts` (`status|info|set|delete|test|me|menu`), and `scripts/update-tgapi.sh`.

> **Safety:** Never overwrite a running project (`--force` required). Never commit `.env` or real tokens.

---

## Phase 2 — Fast Modular Architecture (Zero Runtime Bloat)

Keep `bot.ts` and `server.ts` thin. Build client features in clean, single-purpose modules:

```text
/opt/<slug>/
├── AGENTS.md              # Project map & live commands (auto-generated)
├── docs/TG_API.md         # Bot API 10.5 wrapper cheat-sheet
├── docs/MINIAPP.md        # Mini App auth, CSP & smoke-test guide
├── bot.ts                 # Boot, commands, menu button, webhook/polling, shutdown
├── config.ts              # Typed Bun.env loader
├── server.ts              # Native Bun.serve() (12 MB body limit, webhook + Mini App)
├── db.ts                  # bun:sqlite (WAL) OR Bun.SQL (MariaDB) schema + repo functions
├── router.ts              # Thin update dispatcher -> handlers/
├── handlers/
│   ├── commands/          # /start, /help, /admin, /broadcast, ...
│   ├── callbacks/         # Inline & <tg-button> callback routers
│   └── events/            # my_chat_member, chat_join_request, pre_checkout_query, media capture
├── middlewares/           # ownerOnly, rateLimit, initDataAuth
├── services/              # Core domain logic (broadcast queue, AI stream, payments, Rich compiler)
├── miniapp/
│   ├── api.ts             # Scoped REST API (HMAC-SHA256 initData required on all non-health routes)
│   └── public/            # index.html, styles.css, app.js (theme vars + safe-area insets + ./api/*)
└── tg/*.ts                # Flat Bot API 10.5 wrapper (do not modify per-project; sync via update-tgapi.sh)
```

**Efficiency Rules:**
- **Zero extra npm deps by default:** Use native `Bun.env`, `Bun.serve()`, `bun:sqlite`, `Bun.SQL`, `fetch`, `FormData`, `Bun.write()`, `node:crypto`, and `bun test`.
- **Reuse Telegram `file_id`s** via a `media_library` SQLite table instead of re-uploading media on broadcasts.
- **Broadcast pacing (marketing bots):** Queue recipients sequentially with small jitter (`40–60 ms`), rely on `httpClient.ts` 429 retry-after handling, mark `403 Forbidden: bot was blocked` users as inactive instead of crashing.
- **Mini App UX:** Always use relative `./api/...` URLs, Telegram CSS variables (`--tg-theme-*`), `tg.ready()`, `tg.expand()`, safe-area CSS insets, and `HapticFeedback`.
- **Separate git repo per client project:** Run `git init -b main` inside `/opt/<slug>` (`.gitignore` already excludes `.env`, `data/`, `logs/`, `node_modules/`).

---

## Phase 3 — Mandatory Security & Multi-Client Hardening

1. **Mini App auth:** Every endpoint except `/api/health` MUST validate raw `initData` via `extractInitDataFromRequest(req)` + `validateInitData(raw, config.botToken)` — never trust `initDataUnsafe`.
2. **Channel/Group RBAC:** Before posting to any channel/group on behalf of a user, verify `getChatMember(targetChatId, userId)` is `creator` or `administrator` (or allow `config.ownerChatIds`).
3. **Owner-only commands:** Gate admin/broadcast/stats commands with `config.ownerChatIds`.
4. **File & DB hygiene:** Keep `.env` at `chmod 600`; run `chown -R <slug>:<slug> /opt/<slug>` after editing as root; checkpoint SQLite WAL (`PRAGMA wal_checkpoint(TRUNCATE);`) before backups/migrations.
5. **Uploads:** Cap Nginx (`10m`) and Bun (`12m`), validate MIME/extension, never trust user filenames in filesystem paths.

---

## Phase 4 — Fast Verification Gate (Run Every Time)

```bash
cd /opt/<slug>
chown -R <slug>:<slug> /opt/<slug> && chmod 600 .env
bun check                                  # Must be 0 type errors
systemctl restart <slug>
bun run webhook:status                     # Local /health + getMe + webhook + menu button
journalctl -u <slug> -n 30 --no-pager      # Confirm clean boot, 0 runtime errors
```

For Mini App bots, also verify:
1. `GET https://<domain><MINIAPP_PATH>/` → `HTTP 200` (`text/html`, no `X-Frame-Options: DENY`).
2. `GET https://<domain><MINIAPP_PATH>/api/health` → `HTTP 200`.
3. `POST https://<domain><MINIAPP_PATH>/api/<private>` without `initData` → `HTTP 401`, and with fresh HMAC-SHA256-signed `initData` → `HTTP 200` (snippet in `docs/MINIAPP.md`).

For teardown:
```bash
sudo bash /opt/tgwebhooksetup/bun-webhook-uninstall.sh <slug> [--yes] [--drop-db] [--remove-domain]
```
