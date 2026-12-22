---
name: tgwebhooksetup
description: >-
  Architecture, provisioning and uninstall flows, Project Map, modular
  TypeScript Telegram Bot API 10.5 wrapper reference (templates/templateBun/tg/),
  Bun 1.5 + TypeScript CLI (cli/), starter Bot + Mini App template
  (templates/templateBun/starter/), generated project & server artifacts,
  Do-Not-Break invariants, dev->main branching workflow, and Change History for
  the Bun + systemd Telegram bot setup repository (AllEyEsOnMe9977/tgwebhooksetup).
  Load this skill BEFORE reading, editing, or pushing files in tgwebhooksetup.
---

# `tgwebhooksetup` Project Guide

> **Local Repo:** `C:\Users\alire\.gemini\antigravity\scratch\tgwebhooksetup`
> **GitHub Repo:** `https://github.com/AllEyEsOnMe9977/tgwebhooksetup`
> **Active Dev Branch:** `dev` (all edits, refactors, and tests happen here)
> **Release Branch:** `main` (fast-forward merge from `dev` ONLY after changes are tested & verified)
> **Target Stack:** Debian/Ubuntu (`apt-get`, root/`sudo`), **Bun 1.5+** (`/usr/local/bin/bun`), TypeScript CLI (`cli/`), hardened `systemd`, Nginx + Certbot (webhook + Mini App mode), native `bun:sqlite` or native `Bun.SQL` MariaDB.
> **Strictly Bun-only & Zero Runtime Deps:** Generated bots use native `Bun.env`, `Bun.serve()`, `bun:sqlite`, `Bun.SQL`, `Bun.write()`, and `@types/bun` only.

---

## Mandatory Agent Workflow Rules

### Before editing
1. **Read this skill first** to locate the exact module without scanning the whole repo.
2. **Verify you are on `dev`:** run `git checkout dev; git pull origin dev` (never develop directly on `main`).
3. **Review the Do-Not-Break List** before changing paths, systemd directives, nginx config logic, `.env` keys, `templates/templateBun/tg/`, or uninstall cleanup.

### While editing
4. **Stay strictly Bun-only** — do not introduce Node.js/pm2, Deno, Express, dotenv, mariadb npm driver, or Telegraf boilerplate.
5. **Preserve pure LF (`\n`) line endings** on all `.sh`, `.ts`, `.js`, `.html`, `.css`, `.json`, and `.md` files (enforced by `.gitattributes`).
6. **Keep setup & uninstall symmetric** — mirror any new path, `.env` key, nginx snippet, DB resource, or systemd artifact in `cli/uninstall.ts` and shared `cli/lib/*` helpers.
7. **Never commit real bot tokens or secrets** in tracked files, tests, docs, or this skill.

### After editing
8. **Run verification:**
   - Local: `bash -n bun-webhook-setup.sh bun-webhook-uninstall.sh`, zero `\r` (`0x0D`) bytes, SHA256 check on both `SKILL.md` copies.
   - Server/Bun: `bun install && bun check && bun test`.
9. **Keep BOTH skill copies identical** and **append a Change History row** whenever architecture, scripts, templates, `tg/` API methods, or server artifacts change:
   - Global: `C:\Users\alire\.gemini\config\skills\tgwebhooksetup\SKILL.md`
   - Repo-local: `C:\Users\alire\.gemini\antigravity\scratch\tgwebhooksetup\.agents\skills\tgwebhooksetup\SKILL.md`
10. **Commit and push to `dev` ONLY** during development. Fast-forward `dev` -> `main` and push `origin main` **only after** testing/verification (and explicit user approval), then switch back to `dev`.

---

## 1. Overview & Provisioning Flows

### Flow A: `bun-webhook-setup.sh` -> `cli/setup.ts` (Interactive & `--non-interactive`)
1. **Thin Bash bootstrapper (`bun-webhook-setup.sh`):** Checks `EUID == 0` and `apt-get`, ensures `curl`/`ca-certificates`/`unzip` exist, installs latest Bun (or runs `bun upgrade` if `--upgrade-bun` or Bun < 1.5), **copies** (never symlinks) `/root/.bun/bin/bun` -> `/usr/local/bin/bun` (`chmod 755`), then runs `exec "$BUN_BIN" run "$SCRIPT_DIR/cli/setup.ts" "$@"`.
2. **Input collection (`cli/setup.ts` + `cli/lib/args.ts` + `cli/lib/ui.ts`):**
   - Token, mode (`webhook` | `polling`), project name, install dir (`/opt/<project>` default or `./<project>` / `--dir`).
   - Webhook mode: HTTPS domain, port (auto-picked via `Bun.listen` on `127.0.0.1:0`), webhook path (`/${project}_<random6>`), secret token (UUID), Telegram IP allowlist toggle, Let's Encrypt email, **optional Telegram Mini App** (`--miniapp`, `--miniapp-path`, `--miniapp-title`, `--menu-button`).
   - Owner chat IDs (optional, comma-separated integers).
   - Database choice: `none` | `sqlite` (`bun:sqlite`) | `mariadb` (`Bun.SQL` with `adapter: 'mariadb'`).
3. **System packages & DB (`cli/lib/sys.ts`, `cli/lib/db.ts`):** Installs `nginx`/`certbot`/`python3-certbot-nginx`/`openssl` (webhook) or `openssl` (polling). MariaDB creates DB (`utf8mb4_unicode_ci`) and user for **both** `'user'@'localhost'` and `'user'@'127.0.0.1'`.
4. **Nginx + TLS (`cli/lib/nginx.ts`, webhook mode only):**
   - Writes `/etc/nginx/snippets/${project}-telegram_allowlist.conf`.
   - Checks route collisions against sibling snippets in `/etc/nginx/locations-${domain}/`.
   - **Existing domain:** uses quote/comment-aware brace-depth parser (`insertLocationsInclude`) to insert `include /etc/nginx/locations-${domain}/*.conf;` into the `listen 443` server block (works whether `listen 443` is at the top or bottom like Certbot files), writes project snippet (webhook + optional Mini App `location = <path>` / `location ^~ <path>/` with WebView-safe `frame-ancestors` CSP and NO IP allowlist), runs `nginx -t` (rolls back on failure), reloads Nginx.
   - **New domain:** writes HTTP bootstrap config, runs `certbot --nginx --non-interactive --agree-tos --redirect --hsts`, writes final `# === AUTO-GENERATED: <domain> (TLS) ===` HTTPS block + snippet + renewal hook `/etc/letsencrypt/renewal-hooks/post/reload-nginx.sh`.
5. **Project scaffolding (`cli/lib/scaffold.ts`):**
   - Copies flat `templates/templateBun/tg/*.ts` -> `$PROJECT_DIR/tg/` (`chmod 640`).
   - Copies `templates/templateBun/starter/{config.ts,router.ts,bot.ts}`, plus `server.ts` + `scripts/webhook-manage.ts` (webhook), plus `miniapp/` (when enabled), plus `db.ts` (from `db.sqlite.ts` or `db.mariadb.ts`).
   - Writes `.env` (`chmod 600`), `scripts/update-tgapi.sh` (`chmod 700`), zero-runtime-dep `package.json` (`devDependencies: { "@types/bun": "latest" }`), Bun 1.5 `tsconfig.json`, and `.gitignore`.
   - Creates system user/group, `chown -R`, restores `.env` `600`, runs `sudo -u <project> env HOME=<projectDir> /usr/local/bin/bun install`.
6. **Hardened systemd unit (`cli/lib/systemd.ts`):** Writes `/etc/systemd/system/${project}.service` (`ExecStart=/usr/local/bin/bun run bot.ts`, `User=${project}`, `NoNewPrivileges=true`, `ProtectSystem=strict`, `ProtectHome=true`, `ReadWritePaths=${projectDir}`, `Environment=HOME=${projectDir}`), runs `daemon-reload`, enables & starts.

### Flow B: `bun-webhook-uninstall.sh` -> `cli/uninstall.ts`
1. Checks `EUID == 0`, locates Bun, executes `cli/uninstall.ts`.
2. Finds project dir (`/opt/<project>`, `./<project>`, or `--dir`). Confirms unless `--yes`.
3. Symmetric teardown:
   - Stop/disable/remove systemd unit, `daemon-reload`, `reset-failed`.
   - Best-effort Telegram `deleteWebhook`.
   - Remove Nginx project snippet & allowlist; if 0 `*.conf` remain: for `# === AUTO-GENERATED:` sites offers `--remove-domain` to remove site block + symlink (keeps cert); for **pre-existing** shared sites NEVER deletes the site, only removes `include /etc/nginx/locations-<domain>/*.conf;` + empty dir. Runs `nginx -t && systemctl reload nginx`.
   - If `DB_TYPE=mariadb`: offers `--drop-db` to drop database + both `'user'@'localhost'` and `'user'@'127.0.0.1'`.
   - Removes `$PROJECT_DIR`, system user, and group.

---

## 2. Project Map

| Path | Role |
| :--- | :--- |
| `bun-webhook-setup.sh` | Thin Bash bootstrapper (deps + Bun 1.5 install/upgrade + copy to `/usr/local/bin/bun` + exec `cli/setup.ts`) |
| `bun-webhook-uninstall.sh` | Thin Bash bootstrapper (locates Bun + exec `cli/uninstall.ts`) |
| `cli/setup.ts` | Interactive & `--non-interactive` Bun + TS setup orchestrator (`--list`, `--force`, `--skip-token-verify`, live `getMe` preflight, post-start health check) |
| `cli/list.ts` | Fleet inspector listing all `tgwebhooksetup`-managed systemd bots (status, mode, port, domain/Mini App, DB, memory) |
| `cli/uninstall.ts` | Symmetric teardown orchestrator |
| `cli/lib/args.ts` | Zero-dependency CLI flag parser |
| `cli/lib/ui.ts` | Colored output, readline `Prompter`, validators |
| `cli/lib/sys.ts` | `Bun.spawn` wrappers, `pickFreePort`/`isPortFree`, fast `dpkg -s` `ensureAptPackages`, `verifyBotToken`, `waitForServiceHealth`, apt & system user helpers |
| `cli/lib/nginx.ts` | Brace-depth Nginx parser, collision checks, webhook + Mini App snippet writer, Certbot TLS, symmetric cleanup |
| `cli/lib/db.ts` | MariaDB provisioning & teardown (`localhost` + `127.0.0.1`) |
| `cli/lib/systemd.ts` | Hardened systemd unit generator, installer & remover |
| `cli/lib/scaffold.ts` | Project generator, `.env` builder/parser, `buildAgentsMd`, copies `docs/*.md`, writes `update-tgapi.sh` (syncs `tg/*.ts` + `docs/*.md`) |
| `templates/templateBun/docs/` | Organized `TG_API.md` (Bot API 10.5 + all 24 Rich blocks) and `MINIAPP.md` (routing, CSP, `initData` auth & smoke tests) |
| `.agents/skills/tg-bot-factory/SKILL.md` | Companion AI agent creation pipeline skill for fast multi-client bot & Mini App building (dual-synced with global copy) |
| `templates/templateBun/tg/*.ts` | Modular Telegram Bot API 10.5 wrapper (flat files, extensionless imports, zero deps) |
| `templates/templateBun/starter/` | Type-checked starter project (`config.ts`, `router.ts`, `bot.ts`, `server.ts`, `db.sqlite.ts`, `db.mariadb.ts`, `miniapp/`, `scripts/webhook-manage.ts`) |
| `tests/tg.test.ts` | Deterministic `bun test` suite (Mini App `initData` HMAC/Ed25519, keyboards, HTTP client, files, Nginx parser) |
| `package.json`, `tsconfig.json` | Root Bun 1.5 tooling (`check`, `test`, `lint`, `fmt`, `@types/bun`) |
| `readme.md` | v2.0 documentation |
| `.gitignore`, `.gitattributes` | Bun ignores & LF enforcement (`*.sh`, `*.ts`, `*.js`, `*.html`, `*.css`, `*.json`, `*.md`) |
| `.agents/skills/tgwebhooksetup/SKILL.md` | Repo-local copy of this skill (must stay identical to global copy) |

---

## 3. `templates/templateBun/tg/` Module Reference (Bot API 10.5)

| Module | Key Exports / Methods |
| :--- | :--- |
| `tgApi.ts` | `TelegramAPI` facade (composes `Messaging`, `ChatInfo`, `Files`, `Payments`, `Webhook`), re-exports `./types`, `./miniapp`, `./keyboards`, `TelegramApiError`, `ALL_ALLOWED_UPDATES` |
| `httpClient.ts` | `TelegramHttpClient`, `TelegramApiError`, public `call()`, `getFileDownloadUrl()`, `apiBaseUrl`/`timeoutMs`/`maxRetries`, auto `FormData` binary upload, `AbortSignal.timeout`, `Bun.sleep` 429 retry, benign 400 swallow, `DEBUG_TG_API` |
| `messaging.ts` | `sendMessage`, `sendMessageDraft`, `sendRichMessage`, `sendRichMessageDraft`, `sendWidget`, `sendSharedWidget`, `forwardMessage(s)`, `copyMessage(s)`, `sendPhoto`/`sendLivePhoto`/`sendDocument`/`sendAudio`/`sendVideo`/`sendAnimation`/`sendVoice`/`sendVideoNote`/`sendSticker`/`sendMediaGroup`/`sendPaidMedia`, `sendLocation`/`sendVenue`/`sendContact`/`sendPoll`/`sendChecklist`/`sendDice`, reactions, edits, ephemeral (`editEphemeralMessage*`, `deleteEphemeralMessage`), `deleteMessage(s)`, `answerCallbackQuery`/`InlineQuery`/`WebAppQuery`/`WidgetQuery`/`GuestQuery`, `savePrepared*`, `approve/declineSuggestedPost`, `sendChatAction` |
| `chatInfo.ts` | `getMe(): Promise<BotFullInfo>`, `getBotUsername`, `setMySettings`, commands/name/description/profile photo, `set/getChatMenuButton`, default admin rights, full moderation, invite links + legacy `getChatInviteLinks`/`findInviteLinkStatus`, join requests, forum/private topics, user audios/emoji status/boosts, business & managed bots |
| `payments.ts` | `sendInvoice`, `createInvoiceLink`, `answerShippingQuery`, `answerPreCheckoutQuery`, `getMyStarBalance`, `getStarTransactions`, `refundStarPayment`, `editUserStarSubscription`, `getAvailableGifts`, `sendGift`, `giftPremiumSubscription`, `getUserGifts`, `getChatGifts`, `getUniqueGift`, `convertGiftToStars`, `upgradeGift`, `transferGift` |
| `files.ts` | `getFile`, `isForwardedMessage` (`forward_origin` + legacy), `isForwardedUpdate`, `extractFileInfoFromMessage`, `detectFileFromUpdate`, `downloadFile` (native `Bun.write`), `downloadFileBuffer` |
| `webhook.ts` | `ALL_ALLOWED_UPDATES` (all 29 Bot API 10.5 types), `getUpdates` (POST JSON), `setWebhook`, `deleteWebhook`, `getWebhookInfo`, `logOut`, `close` |
| `miniapp.ts` | `validateInitData` (HMAC-SHA256 + `timingSafeEqual`), `validateInitDataThirdParty` (Ed25519 via Web Crypto), `extractInitDataFromRequest`, official Telegram Ed25519 public keys |
| `keyboards.ts` | `InlineKeyboard`, `ReplyKeyboard`, `removeKeyboard`, `forceReply` |
| `mixin.ts` | `applyMixins` prototype copier |
| `types.ts` | Full Bot API 10.5 types (`BotFullInfo`, `GetMeResult` alias, `BotSettings`, `TelegramUpdate` w/ 29 fields, `InputRichMessage` w/ 10.1–10.5 blocks, `ValidatedInitData`, `WebhookInfo`, Stars/Gifts, etc.) |

---

## 4. Generated Target Project Layout & Server Artifacts

### Generated Project (`/opt/<project>` or `./<project>`)
```text
<project-name>/
├── .env                         # chmod 600 (loaded natively via Bun.env)
├── bot.ts                       # chmod 640 (webhook/polling, commands, menu button, shutdown)
├── config.ts                    # chmod 640 (typed Bun.env loader)
├── router.ts                    # chmod 640 (update router)
├── server.ts                    # chmod 640 (native Bun.serve — webhook mode only)
├── db.ts                        # chmod 640 (optional bun:sqlite or Bun.SQL MariaDB)
├── miniapp/                     # optional Mini App (api.ts + public/{index.html,styles.css,app.js})
├── data/                        # sqlite file (sqlite mode only)
├── logs/                        # runtime logs go to journald
├── scripts/
│   ├── webhook-manage.ts        # chmod 700 (webhook mode: info|set|delete|test|me|menu)
│   └── update-tgapi.sh          # chmod 700 (syncs templates/templateBun/tg/*.ts)
├── tg/*.ts                      # chmod 640 (copied from templates/templateBun/tg/)
├── handlers/{commands,callbacks,events}/.gitkeep
├── middlewares/.gitkeep, services/.gitkeep, models/.gitkeep, utils/.gitkeep, config/.gitkeep
├── package.json                 # zero runtime deps; devDependencies: @types/bun
├── tsconfig.json                # Bun 1.5 config
└── .gitignore
```

### Server System Paths
- Bun binary: `/usr/local/bin/bun` (copied from `/root/.bun/bin/bun`, `chmod 755`)
- systemd unit: `/etc/systemd/system/<project>.service` (`User=<project>`, `ProtectSystem=strict`, `ProtectHome=true`, `NoNewPrivileges=true`, `ReadWritePaths=<project-dir>`, `Environment=HOME=<project-dir>`)
- Nginx site config: `/etc/nginx/sites-available/<domain>.conf` (or pre-existing shared site)
- Nginx per-bot snippet: `/etc/nginx/locations-<domain>/<project>.conf` (webhook + optional Mini App)
- Nginx IP allowlist snippet: `/etc/nginx/snippets/<project>-telegram_allowlist.conf`
- Certbot renewal hook: `/etc/letsencrypt/renewal-hooks/post/reload-nginx.sh`

---

## 5. Do-Not-Break Invariants

1. **Never move or rename `templates/templateBun/tg/`** and keep all files flat (`*.ts`) with extensionless relative imports — required by `scripts/update-tgapi.sh`.
2. **Always copy (never symlink) `/root/.bun/bin/bun` -> `/usr/local/bin/bun`** and install `unzip` before running `https://bun.sh/install`.
3. **Always keep `Environment=HOME=${PROJECT_DIR}` and hardening directives in the systemd unit.**
4. **Keep setup & uninstall symmetric** across `cli/setup.ts`, `cli/uninstall.ts`, and `cli/lib/*` (never delete a pre-existing shared Nginx site on uninstall).
5. **Preserve the `TelegramAPI` facade contract** (`new TelegramAPI(token, options)` + `export * from './types'` + legacy aliases).
6. **Keep pure LF (`\n`) line endings** across all code/scripts/docs/templates.
7. **Never commit real bot tokens or secrets.**
8. **Branch discipline:** Work and test on `dev` first. Fast-forward `dev` -> `main` only after verification + user approval, leaving checkout on `dev`.

---

## 6. Verification & Git Workflow Commands

```powershell
Set-Location C:\Users\alire\.gemini\antigravity\scratch\tgwebhooksetup

# 1. Bash syntax check (Git Bash)
& "C:\Program Files\Git\bin\bash.exe" -n bun-webhook-setup.sh
& "C:\Program Files\Git\bin\bash.exe" -n bun-webhook-uninstall.sh

# 2. Verify zero CR (0x0D) bytes across tracked text files
Get-ChildItem -Recurse -Include *.sh,*.ts,*.js,*.html,*.css,*.json,*.md -File | Where-Object { $_.FullName -notmatch '\\(\.git|node_modules)\\' } | ForEach-Object {
  $bytes = [System.IO.File]::ReadAllBytes($_.FullName)
  if ($bytes -contains 13) { throw "CRLF found in $($_.FullName)" }
}

# 3. Verify dual skill copies match identically
$h1 = (Get-FileHash ".agents\skills\tgwebhooksetup\SKILL.md" -Algorithm SHA256).Hash
$h2 = (Get-FileHash "C:\Users\alire\.gemini\config\skills\tgwebhooksetup\SKILL.md" -Algorithm SHA256).Hash
if ($h1 -ne $h2) { throw "Skill copies differ: $h1 vs $h2" }
```

---

## 7. Change History

| Date | Branch(es) | Files Touched | Summary |
| :--- | :--- | :--- | :--- |
| 2026-12-22 | `dev`, `main` | Removed `deno-webhook-setup.sh`, `setupPro.sh`, `templates/{package.json,setWebhook.js,setupRedis.js,src/**}`; updated `bun-webhook-setup.sh`, `.gitignore`, `readme.md`; added `.gitattributes`, `.agents/skills/tgwebhooksetup/SKILL.md` (and global copy) | Cloned locally; stripped all non-Bun (Deno & Node/pm2) scripts and legacy templates; fixed `(bun:sqlite)` typo; added LF `.gitattributes`; rewrote `readme.md`; created dual-synced `tgwebhooksetup` skill. |
| 2026-12-22 | `dev` | `package.json`, `tsconfig.json`, `.gitattributes`, `bun-webhook-setup.sh`, `bun-webhook-uninstall.sh`, `cli/**`, `templates/templateBun/tg/**`, `templates/templateBun/starter/**`, `tests/tg.test.ts`, `readme.md`, both `SKILL.md` copies | v2.0 rewrite to 100% Bun 1.5 + TypeScript CLI with zero runtime dependencies (`Bun.env`, `Bun.serve()`, `bun:sqlite`, `Bun.SQL` MariaDB, `Bun.write()`). Upgraded `tg/` wrapper to full Telegram Bot API 10.5 (`BotFullInfo`, `setMySettings`, 29 `ALL_ALLOWED_UPDATES`, streaming/rich messages, widgets, ephemeral messages, Stars/Gifts, auto `FormData` upload, fluent keyboards, HMAC-SHA256 & Ed25519 Mini App `initData` validation). Added full Telegram Mini App auto-setup (Nginx WebView-safe route + frontend + authenticated API + `setChatMenuButton`), brace-depth Nginx parser, symmetric uninstall, and unit tests. |
| 2026-12-22 | `dev`, `main` | `templates/templateBun/tg/types.ts`, both `SKILL.md` copies | Aligned Rich Message TypeScript definitions 100% with official Telegram Bot API 10.5 spec (recursive `RichText` union, `RichMessageButton`, `RichBlockCaption`, `RichBlockTableCell`, `InputRichBlockListItem`, all 24 exact `InputRichBlock` discriminators, `InputRichMessage.{is_rtl,skip_entity_detection,media}`, `InputRichMessageMedia`); fast-forward merged `dev` -> `main` after live verification on 157. |
| 2026-12-22 | `dev`, `main` | `templates/templateBun/docs/{TG_API,MINIAPP}.md`, `cli/list.ts`, `cli/setup.ts`, `cli/lib/{sys,scaffold}.ts`, `templates/templateBun/starter/{server.ts,scripts/webhook-manage.ts}`, `package.json`, `readme.md`, `tests/tg.test.ts`, `.agents/skills/tg-bot-factory/SKILL.md` (and global), both `tgwebhooksetup/SKILL.md` copies | Added organized Bot API 10.5 & Mini App docs (copied into every project and synced by `update-tgapi.sh`), auto-generated project `AGENTS.md`, `cli/list.ts` fleet dashboard (`--list`), live `getMe` token preflight, fast `dpkg -s` apt skip, overwrite guard (`--force`), post-start `/health` probe, `12 MB` `Bun.serve` body limit, `webhook:status` command, unit tests for `buildAgentsMd`/`buildEnvContent`, and dual-synced `tg-bot-factory` AI bot-building pipeline skill. |
