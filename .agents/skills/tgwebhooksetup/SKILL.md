---
name: tgwebhooksetup
description: >-
  Architecture, provisioning and uninstall flows, Project Map, modular
  TypeScript Telegram Bot API wrapper reference (templates/templateBun/tg/),
  generated project & server artifacts, Do-Not-Break invariants, dev->main
  branching workflow, and Change History for the Bun + systemd Telegram bot
  setup repository (AllEyEsOnMe9977/tgwebhooksetup). Load this skill BEFORE
  reading, editing, or pushing files in tgwebhooksetup.
---

# `tgwebhooksetup` Project Guide

> **Local Repo:** `C:\Users\alire\.gemini\antigravity\scratch\tgwebhooksetup`
> **GitHub Repo:** `https://github.com/AllEyEsOnMe9977/tgwebhooksetup`
> **Active Dev Branch:** `dev` (all edits, refactors, and tests happen here)
> **Release Branch:** `main` (fast-forward merge from `dev` ONLY after changes are tested & verified)
> **Target Stack:** Debian/Ubuntu (`apt-get`, root/`sudo`), Bun (`/usr/local/bin/bun`), hardened `systemd`, Nginx + Certbot (webhook mode), optional `bun:sqlite` or MariaDB.
> **Strictly Bun-only:** All legacy Deno (`deno-webhook-setup.sh`) and Node/pm2 (`setupPro.sh`, `templates/src/`, `templates/package.json`, `templates/setWebhook.js`, `templates/setupRedis.js`) files have been permanently removed.

---

## Mandatory Agent Workflow Rules

### Before editing
1. **Read this skill first** to locate the exact script/module without scanning the whole repo.
2. **Verify you are on `dev`:** run `git checkout dev; git pull origin dev` (never develop directly on `main`).
3. **Review the Do-Not-Break List** before changing paths, systemd directives, nginx config logic, `.env` keys, `templates/templateBun/tg/`, or uninstall cleanup.

### While editing
4. **Stay strictly Bun-only** — do not reintroduce Deno, Node.js/pm2, or Telegraf boilerplate.
5. **Preserve pure LF (`\n`) line endings** on all `.sh`, `.ts`, `.json`, and `.md` files (enforced by `.gitattributes` and critical for Linux Bash execution).
6. **Keep setup & uninstall symmetric** — whenever `bun-webhook-setup.sh` adds/renames a path, `.env` key, nginx snippet, DB resource, or systemd artifact, mirror the change in `bun-webhook-uninstall.sh`.

### After editing
7. **Run local verification:** `bash -n bun-webhook-setup.sh bun-webhook-uninstall.sh` (via Git Bash on Windows) and verify zero `\r` (`0x0D`) bytes in all `.sh` and `.ts` files.
8. **Keep BOTH skill copies identical** and **append a Change History row** whenever architecture, scripts, prompts, generated layout, `tg/` API methods, or server artifacts change:
   - Global: `C:\Users\alire\.gemini\config\skills\tgwebhooksetup\SKILL.md`
   - Repo-local: `C:\Users\alire\.gemini\antigravity\scratch\tgwebhooksetup\.agents\skills\tgwebhooksetup\SKILL.md`
9. **Commit and push to `dev` ONLY** during development. Fast-forward `dev` -> `main` and push `origin main` **only after** testing/verification (and explicit user approval), then switch back to `dev`.

---

## 1. Overview & Provisioning Flows

**`tgwebhooksetup`** is a minimal, Bun-only Bash automation toolkit that provisions production-ready Telegram bots on Debian/Ubuntu servers using native `systemd` supervision, an optional reverse-proxy/TLS stack (webhook mode), optional SQLite (`bun:sqlite`) or MariaDB storage, and a lightweight custom TypeScript Telegram Bot API wrapper (`templates/templateBun/tg/`).

### Flow A: `bun-webhook-setup.sh` (Interactive Installer)
1. **Preflight:** Checks `EUID == 0` and `apt-get` availability.
2. **Bun install & binary exposure:** Installs Bun via `https://bun.sh/install` if missing, then **copies** (never symlinks) `/root/.bun/bin/bun` -> `/usr/local/bin/bun` (`chmod 755`) so the unprivileged service user can execute Bun under `ProtectHome=true`.
3. **Interactive prompts:** Bot token (regex-validated), mode (`webhook` default or `polling`), project name (`^[A-Za-z0-9._-]+$`), webhook domain (`https://...`), backend port (auto-picks free `127.0.0.1` port if blank), webhook path (`/${PROJECT_NAME}_<6-char-random>` default), install dir (`/opt/<project>` or `./<project>`), webhook secret token (auto-UUID if blank), Telegram IP allowlist toggle, required comma-separated owner chat IDs, Let's Encrypt email, and DB choice (`none` | `sqlite` via `bun:sqlite` | `mariadb`).
4. **System packages & DB provisioning:** Installs `nginx`, `certbot`, `python3-certbot-nginx`, `curl`, `openssl`, `ca-certificates`, `python3` (omits nginx/certbot in polling mode). For MariaDB: installs `mariadb-server` if missing and idempotently runs `CREATE DATABASE IF NOT EXISTS` (`utf8mb4_unicode_ci`) + `CREATE USER IF NOT EXISTS` + `GRANT ALL PRIVILEGES`.
5. **Nginx + TLS (webhook mode only):**
   - Writes per-project allowlist snippet `/etc/nginx/snippets/${PROJECT_NAME}-telegram_allowlist.conf` (`149.154.160.0/20`, `91.108.4.0/22` or comment-only).
   - **Existing domain detected:** follows symlink under `/etc/nginx/sites-enabled/`, safely inserts `include /etc/nginx/locations-${DOMAIN_CLEAN}/*.conf;` (via comment marker, `location / { return 404; }`, or depth-aware Python 443-block inserter), writes `/etc/nginx/locations-${DOMAIN_CLEAN}/${PROJECT_NAME}.conf`, validates with `nginx -t`, and reloads.
   - **New domain:** writes HTTP bootstrap config, runs `certbot --nginx --non-interactive --agree-tos --redirect --hsts`, writes final HTTPS server block with HSTS/security headers + `include /etc/nginx/locations-${DOMAIN_CLEAN}/*.conf;` + `/health`, writes webhook snippet, reloads nginx, and creates `/etc/letsencrypt/renewal-hooks/post/reload-nginx.sh` if absent.
6. **Project scaffolding:**
   - `.env` (`chmod 600`, `umask 077`): `BOT_MODE`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_SECRET`, `BOT_OWNER_CHAT_IDS`, `DEBUG_TG_API=0`, `WEBHOOK_DOMAIN`, `WEBHOOK_PATH`, `PORT`, `DB_TYPE`, plus `DB_FILE` (sqlite) or `DB_HOST`/`DB_PORT`/`DB_NAME`/`DB_USER`/`DB_PASS` (mariadb).
   - `scripts/webhook-manage.sh` (`chmod 700`, webhook mode only): `info | delete | set | test`.
   - `scripts/update-tgapi.sh` (`chmod 700`): re-copies `$SCRIPT_DIR/templates/templateBun/tg/*.ts` into `$DIR/tg/`, sets permissions/ownership, restarts the systemd service, and prints status.
   - Empty modular directories with `.gitkeep`: `handlers/{commands,callbacks,events}`, `middlewares`, `services`, `models`, `utils`, `config`.
   - Optional `db.ts`: `bun:sqlite` (`PRAGMA journal_mode = WAL;`) or `mariadb` pool (`connectionLimit: 5`, startup connectivity check).
   - Copies `templates/templateBun/tg/*.ts` -> `$PROJECT_DIR/tg/` (`chmod 640`).
   - Generates `bot.ts` (Express 5 webhook server binding `127.0.0.1:${PORT}` with `X-Telegram-Bot-Api-Secret-Token` check, immediate `200`, startup `notifyOwnersOnStartup()`, `setWebhook`; OR `getUpdates` long-polling loop after `deleteWebhook()`).
   - Generates `package.json` (`"start": "bun run bot.ts"`, `"dev": "bun --watch run bot.ts"`, deps: `dotenv`, plus `express` for webhook and `mariadb` for MariaDB; devDeps: `@types/node`, `bun-types`, plus `@types/express` for webhook), `tsconfig.json` (IDE/`tsc --noEmit` only), and project `.gitignore`.
7. **Systemd unit & launch:** Creates hardened `/etc/systemd/system/${PROJECT_NAME}.service`, creates dedicated system user/group (`--system --no-create-home --shell /usr/sbin/nologin`), `chown -R`, restores `.env` `chmod 600`, runs `sudo -u "$PROJECT_NAME" env HOME="$PROJECT_DIR" "$BUN_BIN" install`, runs `systemctl daemon-reload`, and enables/starts the service.

### Flow B: `bun-webhook-uninstall.sh` (Full Project Teardown)
1. **Locate project:** Checks `/opt/<project-name>`, then `./<project-name>`, else prompts for full path (can continue even if dir is already gone).
2. **Confirm:** Requires re-typing `<project-name>` exactly.
3. **Teardown sequence:**
   - Stop, disable, delete `/etc/systemd/system/${PROJECT_NAME}.service`, `daemon-reload`, `reset-failed`.
   - Best-effort Telegram `deleteWebhook` (reads `TELEGRAM_BOT_TOKEN` from `.env`).
   - Remove `/etc/nginx/locations-<domain>/<project>.conf` and `/etc/nginx/snippets/<project>-telegram_allowlist.conf`; if zero `*.conf` remain in `locations-<domain>/`, offers to remove site config + include dir (keeps Let's Encrypt cert). Runs `nginx -t && systemctl reload nginx`.
   - If `DB_TYPE=mariadb`, offers to `DROP DATABASE IF EXISTS` and `DROP USER IF EXISTS`.
   - Removes `$PROJECT_DIR`.
   - Deletes dedicated system user and group.
   - Leaves nginx, certbot, Bun, `mariadb-server`, and TLS certs intact.

---

## 2. Project Map

| Path | Role |
| :--- | :--- |
| `bun-webhook-setup.sh` | Interactive Bun + systemd + Nginx/Certbot + DB installer (single-source provisioning script) |
| `bun-webhook-uninstall.sh` | Full teardown script mirroring artifacts created by `bun-webhook-setup.sh` |
| `templates/templateBun/tg/tgApi.ts` | Public facade class `TelegramAPI` composing feature mixins + re-exporting `./types` |
| `templates/templateBun/tg/httpClient.ts` | Core `_call<T>()` HTTP engine: retry/backoff, 429 flood-wait, benign 400 swallow, `DEBUG_TG_API` logging |
| `templates/templateBun/tg/messaging.ts` | Text, rich messages, forwards/copies, media, reactions, edits, deletes, callback ACKs, chat actions, invoices |
| `templates/templateBun/tg/files.ts` | `getFile`, forwarded detection, message/update file extraction, `downloadFile` |
| `templates/templateBun/tg/chatInfo.ts` | `getMe`, cached `getBotUsername`, invite links, membership checks, chat metadata |
| `templates/templateBun/tg/webhook.ts` | `getUpdates`, `setWebhook`, `deleteWebhook` |
| `templates/templateBun/tg/mixin.ts` | `applyMixins(Base, mixins)` prototype method copier |
| `templates/templateBun/tg/types.ts` | Pure TypeScript interfaces (responses, messages, updates, files, invites, rich messages) |
| `readme.md` | Bun-only setup, usage, maintenance, uninstall, and branching documentation |
| `.gitignore` | Bun-focused ignores (`node_modules/`, `.bun/`, lockfiles, `.env*`, `logs/`, `data/`, `dist/`) |
| `.gitattributes` | Enforces LF (`\n`) endings on `*`, `*.sh`, `*.ts`, `*.json`, `*.md` |
| `.agents/skills/tgwebhooksetup/SKILL.md` | Repo-local copy of this skill (must stay identical to global copy) |

---

## 3. `templates/templateBun/tg/` Module Reference

| Module | Key Exports / Methods | Notes |
| :--- | :--- | :--- |
| `tgApi.ts` | `export class TelegramAPI extends TelegramHttpClient`, `export interface TelegramAPI extends ...`, `export * from './types'` | Calls `applyMixins(TelegramAPI, [TelegramMessaging, TelegramChatInfo, TelegramFiles, TelegramWebhook])`. Preserve single-class API surface. |
| `httpClient.ts` | `TelegramHttpClient`: `constructor(botToken, { logger = console })`, `_compactPayload(value, maxLen = 300)`, `_call<T>(method, data = {}, isPost = true)` | Reads `DEBUG_TG_API=1\|true`. Suppresses empty `getUpdates` logs when debug is off. Handles HTTP `429` & Bot API `ok:false` `retry_after`. Swallows stale `answerCallbackQuery` (`query is too old\|query ID is invalid`) and no-op `editMessageText`/`editMessageReplyMarkup` (`message is not modified`). Retries `ECONNRESET\|ENOTFOUND\|ETIMEDOUT` up to 3x (`2^n * 1000ms`). |
| `messaging.ts` | `sendMessage`, `sendRichMessage`, `sendRichMessageDraft`, `forwardMessage`, `copyMessage`, `sendPhoto`, `sendDocument`, `sendAudio`, `sendVideo`, `sendMediaGroup`, `sendLocation`, `sendContact`, `sendSticker`, `sendAnimation`, `setMessageReaction`, `editMessageText`, `deleteMessage`, `answerCallbackQuery`, `sendChatAction`, `sendInvoice` | `setMessageReaction` wraps string or string[] emojis into `{ type: 'emoji', emoji }[]`. |
| `files.ts` | `getFile`, `_fileDownloadUrl` (private), `isForwardedMessage`, `isForwardedUpdate`, `extractFileInfoFromMessage`, `detectFileFromUpdate`, `downloadFile` | Uses `fs` to stream/write downloaded files to `dest`. |
| `chatInfo.ts` | `getMe`, `getBotUsername` (cached in `_meCache`), `createChatInviteLink`, `getChatInviteLinks`, `findInviteLinkStatus`, `revokeChatInviteLink`, `editChatInviteLink`, `isUserInChat`, `getUserProfilePhotos`, `getChat`, `getChatAdministrators`, `getChatMember`, `getChatMembersCount` | Only `TelegramChatInfo` holds `_meCache`; mixins do not run constructors. |
| `webhook.ts` | `getUpdates`, `setWebhook`, `deleteWebhook` | `getUpdates` uses GET (`isPost = false`). |
| `mixin.ts` | `applyMixins(Base, mixins)` | Copies prototype property descriptors (excluding `constructor`) onto `Base.prototype`. |
| `types.ts` | `Logger`, `TelegramAPIOptions`, `TelegramParams`, `TelegramResponseEnvelope<T>`, `TelegramMessage`, `TelegramUpdate`, `FileInfo`, `FileInfoWithDownload`, `ChatInviteLink`, `ChatMember`, `GetFileResult`, `GetMeResult`, `RichTextButton`, `RichTableCell`, `RichBlockPhoto`, `RichBlockParagraph`, `RichBlockExpandableBlockquote`, `RichBlockTable`, `RichBlockButtons`, `InputRichBlock`, `InputRichMessage` | Pure types — no runtime code. |

---

## 4. Generated Target Project Layout & Server Artifacts

### Generated Project (`/opt/<project>` or `./<project>`)
```text
<project-name>/
├── .env                         # chmod 600
├── bot.ts                       # chmod 640 (Express 5 webhook or polling)
├── db.ts                        # chmod 640 (only if sqlite or mariadb)
├── data/                        # sqlite file (only if sqlite)
├── logs/                        # runtime logs go to journald
├── scripts/
│   ├── webhook-manage.sh        # chmod 700 (webhook mode only)
│   └── update-tgapi.sh          # chmod 700 (syncs templates/templateBun/tg/*.ts)
├── tg/*.ts                      # chmod 640 (copied from templates/templateBun/tg/)
├── handlers/{commands,callbacks,events}/.gitkeep
├── middlewares/.gitkeep
├── services/.gitkeep
├── models/.gitkeep
├── utils/.gitkeep
├── config/.gitkeep
├── package.json
├── tsconfig.json
└── .gitignore
```

### Server System Paths
- Bun binary: `/usr/local/bin/bun` (copied from `/root/.bun/bin/bun`, `chmod 755`)
- systemd unit: `/etc/systemd/system/<project>.service` (`chmod 644`, `User=<project>`, `ProtectSystem=strict`, `ProtectHome=true`, `NoNewPrivileges=true`, `ReadWritePaths=<project-dir>`, `Environment=HOME=<project-dir>`)
- Nginx site config: `/etc/nginx/sites-available/<domain>.conf` (symlinked in `/etc/nginx/sites-enabled/`)
- Nginx per-bot snippet: `/etc/nginx/locations-<domain>/<project>.conf`
- Nginx IP allowlist snippet: `/etc/nginx/snippets/<project>-telegram_allowlist.conf`
- Certbot renewal hook: `/etc/letsencrypt/renewal-hooks/post/reload-nginx.sh`

---

## 5. Task Guide ("Where to Edit")

| Request Type | Edit Location(s) |
| :--- | :--- |
| Add a new Telegram Bot API method | Appropriate mixin under `templates/templateBun/tg/{messaging,files,chatInfo,webhook}.ts` + types in `types.ts` (note: `tgApi.ts` picks it up automatically via `applyMixins` & interface merge) |
| Change HTTP retries, 429 handling, benign 400 swallowing, or logging | `templates/templateBun/tg/httpClient.ts` |
| Change generated starter `bot.ts` behavior or `ALLOWED_UPDATES` | `bun-webhook-setup.sh` (heredoc under `# ---------- bot.ts`) + `webhook-manage.sh` if `allowed_updates` changed |
| Change generated `db.ts`, `package.json`, or `tsconfig.json` | `bun-webhook-setup.sh` (corresponding heredoc section) |
| Change systemd unit directives or Bun install behavior | `bun-webhook-setup.sh` (`install_bun` / systemd unit heredoc) |
| Change nginx config, TLS bootstrap, or IP allowlist | `bun-webhook-setup.sh` (`ensure_locations_include`, `write_webhook_snippet`, allowlist/certbot blocks) **AND** check `bun-webhook-uninstall.sh` |
| Change `update-tgapi.sh` sync behavior | `bun-webhook-setup.sh` (`# ---------- update-tgapi.sh`) |
| Change uninstall prompts or cleanup steps | `bun-webhook-uninstall.sh` |
| Update usage/docs | `readme.md` + both copies of this `SKILL.md` |

---

## 6. Do-Not-Break Invariants

1. **Never move or rename `templates/templateBun/tg/`** — hardcoded in both `bun-webhook-setup.sh` and every deployed project's `scripts/update-tgapi.sh`.
2. **Always copy (never symlink) `/root/.bun/bin/bun` -> `/usr/local/bin/bun`** — `ProtectHome=true` and `/root` permissions block the unprivileged service user from resolving a symlink into `/root`.
3. **Always keep `Environment=HOME=${PROJECT_DIR}` in the systemd unit** — Bun writes cache/config under `$HOME`, which would fail under `ProtectHome=true`.
4. **Keep `bun-webhook-setup.sh` and `bun-webhook-uninstall.sh` symmetric** for all generated paths, `.env` keys, nginx snippets, DB resources, and systemd units.
5. **Preserve idempotent shared-domain nginx wiring** (`locations-<domain>/<project>.conf`) and MariaDB `CREATE ... IF NOT EXISTS` so multiple bots safely coexist on one server/domain.
6. **Preserve the `TelegramAPI` facade contract** in `tgApi.ts` (`new TelegramAPI(token, options)` + `export * from './types'`).
7. **Keep pure LF (`\n`) line endings** on all `.sh` and `.ts` files (never commit CRLF).
8. **Branch discipline:** Work and test on `dev` first. Fast-forward `dev` -> `main` only after verification, and always leave local checkout on `dev`.

---

## 7. Verification & Git Workflow Commands

### Local Verification (PowerShell on Windows)
```powershell
Set-Location C:\Users\alire\.gemini\antigravity\scratch\tgwebhooksetup

# 1. Bash syntax check (Git Bash)
& "C:\Program Files\Git\bin\bash.exe" -n bun-webhook-setup.sh
& "C:\Program Files\Git\bin\bash.exe" -n bun-webhook-uninstall.sh

# 2. Verify zero CR (0x0D) bytes in .sh and .ts files
Get-ChildItem -Recurse -Include *.sh,*.ts -File | Where-Object { $_.FullName -notmatch '\\\.git\\' } | ForEach-Object {
  $bytes = [System.IO.File]::ReadAllBytes($_.FullName)
  if ($bytes -contains 13) { throw "CRLF found in $($_.FullName)" }
}

# 3. Verify dual skill copies match identically
$h1 = (Get-FileHash ".agents\skills\tgwebhooksetup\SKILL.md" -Algorithm SHA256).Hash
$h2 = (Get-FileHash "C:\Users\alire\.gemini\config\skills\tgwebhooksetup\SKILL.md" -Algorithm SHA256).Hash
if ($h1 -ne $h2) { throw "Skill copies differ: $h1 vs $h2" }
```

### Standard `dev` -> `main` Promotion
```powershell
# Normal feature/fix cycle (stay on dev):
git checkout dev
git add -A
git commit -m "<type>: <concise summary>"
git push origin dev

# ONLY after changes are tested & verified (promote to main):
git checkout main
git merge --ff-only dev
git push origin main
git checkout dev
```

---

## 8. Change History

| Date | Branch(es) | Files Touched | Summary |
| :--- | :--- | :--- | :--- |
| 2026-12-22 | `dev`, `main` | Removed `deno-webhook-setup.sh`, `setupPro.sh`, `templates/{package.json,setWebhook.js,setupRedis.js,src/**}`; updated `bun-webhook-setup.sh`, `.gitignore`, `readme.md`; added `.gitattributes`, `.agents/skills/tgwebhooksetup/SKILL.md` (and global copy) | Cloned locally to scratch workspace; stripped all non-Bun (Deno & Node/pm2) scripts and legacy templates; fixed `(node:sqlite)` -> `(bun:sqlite)` typo in `bun-webhook-setup.sh`; added LF `.gitattributes`; streamlined `.gitignore`; rewrote `readme.md` for Bun-only + `dev`->`main` workflow; created dual-synced `tgwebhooksetup` skill; pushed both `dev` and `main` in sync. |
