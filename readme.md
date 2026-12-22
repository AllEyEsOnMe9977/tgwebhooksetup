# tgwebhooksetup — Bun 1.5 + TypeScript Telegram Bot & Mini App Auto-Setup

100% **Bun 1.5 + TypeScript** automated installer and uninstaller for Debian/Ubuntu servers. Provisions a zero-runtime-dependency Telegram bot — and optional **Telegram Mini App** with HMAC-SHA256 `initData` authentication — behind hardened `systemd`, Nginx + Let's Encrypt TLS, and native `bun:sqlite` or `Bun.SQL` MariaDB.

| Script | Purpose |
|---|---|
| `bun-webhook-setup.sh` | Thin Bash bootstrapper: installs/upgrades latest Bun (copies binary to `/usr/local/bin/bun`), then runs `bun run cli/setup.ts` |
| `bun-webhook-uninstall.sh` | Thin Bash bootstrapper: runs `bun run cli/uninstall.ts` for symmetric teardown |
| `cli/setup.ts` | Modular Bun + TypeScript installer (interactive **and** `--non-interactive` flags) |
| `cli/uninstall.ts` | Symmetric teardown (systemd, Telegram `deleteWebhook`, Nginx snippet/include/auto-site, MariaDB DB & users, dir, system user) |

## Highlights (v2.0 — Bun 1.5 & Telegram Bot API 10.5)

- **Zero runtime npm dependencies** in generated bots:
  - Native `Bun.env` auto-loads `.env` (no `dotenv`)
  - Native `Bun.serve()` HTTP server with constant-time webhook secret verification (no `express`)
  - Native `bun:sqlite` (WAL mode) and native `Bun.SQL` MariaDB driver (no `mariadb` package)
  - Native `Bun.write()` file downloads & automatic `FormData` multipart uploads
- **Telegram Bot API 10.5 (`templates/templateBun/tg/`)**:
  - `BotFullInfo` & `setMySettings`, all **29 official `Update` types** (`ALL_ALLOWED_UPDATES`)
  - Streaming drafts (`sendMessageDraft`, `sendRichMessageDraft`), Rich Messages (`sendRichMessage` with 10.1–10.5 blocks)
  - Ephemeral Messages (`editEphemeralMessage*`, `deleteEphemeralMessage`), HTML Widgets (`sendWidget`, `answerWidgetQuery`), Guest Mode (`answerGuestQuery`)
  - Live Photos, Paid Media, Checklists, Batch Forward/Copy/Delete, Forum/Private Topics, Stars & Gifts, Business & Managed Bots
  - Fluent `InlineKeyboard` & `ReplyKeyboard` builders
  - Official Mini App `initData` verification: HMAC-SHA256 (`validateInitData`) & third-party Ed25519 (`validateInitDataThirdParty`)
- **Full Telegram Mini App auto-setup (webhook mode)**:
  - Nginx snippet exposes `location = <miniapp-path>` redirect + `location ^~ <miniapp-path>/` with WebView-safe `frame-ancestors` CSP headers and NO Telegram IP allowlist (while keeping the webhook endpoint protected!)
  - Scaffolds mobile-first Mini App frontend (`miniapp/public/{index.html,styles.css,app.js}`) respecting Bot API 8.0+ safe-area insets + authenticated backend API (`miniapp/api.ts`)
  - Auto-configures Telegram's chat menu button (`setChatMenuButton`) and `/app` command
- **Proper brace-depth Nginx parser** (`cli/lib/nginx.ts`) supporting marker comments, `location / { return 404; }`, and Certbot-style configs where `listen 443` sits at the bottom of the server block, with symmetric cleanup and collision checks.
- **Built-in Bun 1.5 tooling**: `bun check`, `bun test`, `bun lint`, `bun fmt`, `@types/bun`.

## Prerequisites

- Debian/Ubuntu server with `apt-get` and root (`sudo`).
- Bot token from [@BotFather](https://t.me/BotFather).
- For **webhook + Mini App mode**: a public domain pointing to the server IP (ports 80 & 443 open).

## Installation & Usage

```bash
cd /opt
git clone https://github.com/AllEyEsOnMe9977/tgwebhooksetup.git
cd tgwebhooksetup

# Interactive setup
sudo bash bun-webhook-setup.sh
```

### Non-interactive / Automated Setup

```bash
# Webhook + Mini App + SQLite
sudo bash bun-webhook-setup.sh --non-interactive \
  --token "<BOT_TOKEN>" \
  --mode webhook \
  --project my-bot \
  --domain https://bot.example.com \
  --miniapp --miniapp-path /my-app --miniapp-title "My App" --menu-button \
  --opt --db sqlite

# Polling + MariaDB (Bun.SQL)
sudo bash bun-webhook-setup.sh --non-interactive \
  --token "<BOT_TOKEN>" \
  --mode polling \
  --project my-poller \
  --opt --db mariadb
```

Run `sudo bash bun-webhook-setup.sh --help` for all flags (`--port`, `--webhook-path`, `--secret`, `--tg-ips`, `--owners`, `--email`, `--no-miniapp`, `--no-menu-button`, `--db-name`, `--db-user`, `--upgrade-bun`, etc.).

## Generated Project Layout

```text
<project-name>/
├── .env                        # chmod 600 (loaded natively via Bun.env)
├── bot.ts                      # Entry point (webhook/polling, commands, menu button, graceful shutdown)
├── config.ts                   # Typed Bun.env loader & validator
├── router.ts                   # Starter update router (/start, /help, /app, callbacks, web_app_data)
├── server.ts                   # Native Bun.serve() server (webhook mode only)
├── db.ts                       # Native bun:sqlite OR Bun.SQL MariaDB (optional)
├── miniapp/                    # Optional Telegram Mini App (when enabled)
│   ├── api.ts                  # /api/health, /api/me, /api/action (HMAC-SHA256 initData verified)
│   └── public/
│       ├── index.html
│       ├── styles.css
│       └── app.js
├── scripts/
│   ├── webhook-manage.ts       # Pure Bun CLI: info | set | delete | test | me | menu [set]
│   └── update-tgapi.sh         # Syncs templates/templateBun/tg/*.ts & restarts systemd
├── tg/                         # Modular Telegram Bot API 10.5 wrapper (zero deps)
│   ├── tgApi.ts                # TelegramAPI facade + re-exports
│   ├── httpClient.ts           # Timeout, auto FormData, 429 retry, benign 400 swallow, TelegramApiError
│   ├── messaging.ts            # Messages, drafts, rich messages, widgets, media, ephemeral, edits, queries
│   ├── chatInfo.ts             # BotFullInfo, setMySettings, commands, menu button, chats, topics, business
│   ├── payments.ts             # Invoices, Telegram Stars, subscriptions, Gifts
│   ├── files.ts                # getFile, forward_origin detection, Bun.write downloads
│   ├── webhook.ts              # ALL_ALLOWED_UPDATES (29), getUpdates, setWebhook, getWebhookInfo
│   ├── miniapp.ts              # validateInitData (HMAC-SHA256) & validateInitDataThirdParty (Ed25519)
│   ├── keyboards.ts            # InlineKeyboard, ReplyKeyboard, removeKeyboard, forceReply
│   ├── mixin.ts                # Prototype mixin helper
│   └── types.ts                # Pure TypeScript definitions (Bot API 10.5)
├── handlers/{commands,callbacks,events}/.gitkeep
├── middlewares/.gitkeep
├── services/.gitkeep
├── models/.gitkeep
├── utils/.gitkeep
├── config/.gitkeep
├── data/                       # SQLite DB (sqlite mode only)
├── logs/                       # journald holds runtime logs
├── package.json                # Zero runtime deps; devDependencies: @types/bun
├── tsconfig.json               # Official Bun 1.5 config
└── .gitignore
```

## Day-to-Day Commands

```bash
# Service supervision
systemctl status <project>
journalctl -u <project> -f
systemctl restart <project>

# Webhook, Bot & Mini App management (inside /opt/<project>)
bun run check                   # Bun 1.5 native TypeScript type check
bun run webhook:info            # getWebhookInfo
bun run webhook:set             # setWebhook (all 29 Bot API 10.5 updates)
bun run webhook:delete          # deleteWebhook
bun run webhook:me              # getMe (BotFullInfo)
bun run webhook:menu            # getChatMenuButton (or: bun run scripts/webhook-manage.ts menu set)
bun run webhook:test            # Signed POST to live webhook URL

# Sync latest tg/ Bot API 10.5 wrapper from repo
sudo /opt/<project>/scripts/update-tgapi.sh

# Uninstall completely
sudo bash /opt/tgwebhooksetup/bun-webhook-uninstall.sh <project>
# Non-interactive (also drop MariaDB DB/users if applicable):
sudo bash /opt/tgwebhooksetup/bun-webhook-uninstall.sh <project> --yes --drop-db
```

## Development & Tests

```bash
bun install
bun check        # Type-check cli/, tg/, starter/, tests/
bun test         # Deterministic unit tests (initData, keyboards, HTTP client, Nginx parser)
```

### Branching Workflow

- **`dev`**: active development, refactors, and testing.
- **`main`**: stable release branch — fast-forward merge from `dev` only after verification.
