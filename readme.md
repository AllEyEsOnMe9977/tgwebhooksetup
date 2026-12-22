# Telegram Bot Setup Scripts (Bun + systemd)

Interactive Bash installer and uninstaller that turn a fresh Debian/Ubuntu server into a running **Bun + systemd** Telegram bot. The installer asks a series of questions, then provisions everything needed — nginx, Let's Encrypt TLS (in webhook mode), an optional database (`bun:sqlite` or MariaDB), and a modular TypeScript bot project — and starts the bot under a hardened native `systemd` unit so it stays running and survives reboots.

| Script | Purpose |
|---|---|
| `bun-webhook-setup.sh` | Installs Bun (if missing), provisions nginx/TLS/DB, scaffolds a modular Bun + TypeScript bot project, and starts it under `systemd` |
| `bun-webhook-uninstall.sh` | Fully removes a project created by `bun-webhook-setup.sh` (systemd unit, webhook, nginx snippets, optional MariaDB DB/user, project dir, system user) |

## Purpose

Setting up a Telegram bot properly involves repetitive, error-prone steps: putting a domain behind HTTPS, configuring an nginx reverse proxy, generating a webhook secret, wiring up a database, and configuring process supervision so the bot survives SSH disconnects and reboots. `bun-webhook-setup.sh` automates all of that in one interactive run with zero build step (`bun` runs `.ts` directly) and no third-party process manager.

Two update delivery modes are supported:

- **Webhook mode** — Telegram pushes updates to a public HTTPS URL. The script sets up nginx + Let's Encrypt TLS for you. Best for VPS/servers with a public domain.
- **Polling mode** — the bot connects outward to Telegram and pulls updates via `getUpdates`. No domain, nginx, or certificate needed. Best for local machines, home servers, or anything without a public IP.

You can run `bun-webhook-setup.sh` multiple times on the same server to host multiple bots — it detects existing nginx configs for a domain and adds a new location snippet alongside them instead of overwriting anything.

## Prerequisites

- A Debian/Ubuntu server with `apt-get` (the script exits early on other distros).
- Root access (`sudo`).
- A Telegram bot token from [@BotFather](https://t.me/BotFather).
- For **webhook mode only**: a domain name pointing at the server's public IP, with ports 80 and 443 open.
- Your Telegram numeric chat ID(s) — message [@userinfobot](https://t.me/userinfobot) to get yours.

## Installation

First-time clone:

```bash
cd /opt
git clone https://github.com/AllEyEsOnMe9977/tgwebhooksetup.git
cd tgwebhooksetup
```

Run the installer:

```bash
sudo bash bun-webhook-setup.sh
```

### Updating to the latest version of the scripts

Pull the latest changes in place instead of deleting and re-cloning:

```bash
cd /opt/tgwebhooksetup
git fetch origin
git pull origin main
```

If `git pull` reports local changes conflicting with the update, inspect `git status` first and commit or stash anything you want to keep before pulling.

> Re-running `bun-webhook-setup.sh` is safe for adding new bots on the same server — just `git pull` first to make sure you're on the latest version.

## What the installer asks you

Defaults are shown in `[brackets]` — press Enter to accept them.

| Prompt | Notes |
|---|---|
| Telegram bot token | Validated against Telegram's token format before continuing. |
| Bot mode: webhook or polling | `w` (default) or `p`. Controls whether nginx/TLS/domain questions appear. |
| Project name | Used for folder naming, nginx snippet naming, systemd unit naming, and dedicated system user/group. |
| Public HTTPS domain *(webhook mode only)* | Must start with `https://`. |
| Backend port *(webhook mode only)* | Leave blank to auto-pick a free local port on `127.0.0.1`. |
| Custom webhook path *(webhook mode only)* | Leave blank to auto-generate an unguessable path (`/project_XXXXXX`). |
| Place project under `/opt/<project>`? | Otherwise installs under `./<project>`. |
| Secret token *(webhook mode only)* | Leave blank to auto-generate a UUID used to verify `X-Telegram-Bot-Api-Secret-Token`. |
| Restrict to Telegram IP ranges? *(webhook mode only)* | Adds an nginx allowlist snippet so only Telegram's published IP ranges can reach the endpoint. |
| Owner chat IDs | **Required.** Comma-separated integers (negatives allowed). Receives startup alerts and owner-only `/start`. |
| Email for Let's Encrypt *(webhook mode only)* | Used by certbot for renewal notices. |
| Database choice | `none` (default), `sqlite` (built-in `bun:sqlite` with WAL mode, zero extra deps), or `mariadb` (installs/provisions `mariadb-server` + DB + user). |

## What gets installed on the server

- **Bun** (via the official installer) — copied from `/root/.bun/bin/bun` to `/usr/local/bin/bun` so the unprivileged `systemd` service user can run it under `ProtectHome=true`.
- **nginx + certbot** *(webhook mode only)* — reverse proxy, shared-domain snippet includes under `/etc/nginx/locations-<domain>/`, Let's Encrypt TLS certificate, and a post-renewal hook at `/etc/letsencrypt/renewal-hooks/post/reload-nginx.sh`.
- **mariadb-server** *(MariaDB option only)* — provisions database (`utf8mb4_unicode_ci`), user, and privileges idempotently.
- **Hardened `systemd` service** — `/etc/systemd/system/<project-name>.service` running as a dedicated unprivileged user (`--system --no-create-home --shell /usr/sbin/nologin`) with `NoNewPrivileges=true`, `ProtectSystem=strict`, `ProtectHome=true`, `ReadWritePaths=<project-dir>`, and `HOME=<project-dir>`.

## What gets generated in your project folder

```
<project-name>/
├── .env                         # bot token, secret, owner IDs, DEBUG_TG_API, webhook/DB settings (chmod 600)
├── bot.ts                       # starter bot (Express 5 webhook or long-polling) using custom tg/ wrapper
├── db.ts                        # DB helper (only if sqlite or mariadb was selected)
├── data/                        # SQLite database file (sqlite option only)
├── logs/                        # logs directory (runtime output goes to journald)
├── scripts/
│   ├── webhook-manage.sh        # info | set | delete | test (webhook mode only)
│   └── update-tgapi.sh          # re-copies templates/templateBun/tg/*.ts and restarts service
├── tg/                          # custom modular Telegram Bot API wrapper (copied from templates/templateBun/tg/)
│   ├── tgApi.ts                 # TelegramAPI facade class + type re-exports
│   ├── httpClient.ts            # fetch wrapper, 429 retry, benign 400 swallow, network backoff, logging
│   ├── messaging.ts             # messages, rich messages, media, reactions, edits, callbacks, invoices
│   ├── files.ts                 # getFile, forwarded checks, file extraction/detection, downloadFile
│   ├── chatInfo.ts              # getMe/cached username, invite links, membership, chat metadata
│   ├── webhook.ts               # getUpdates, setWebhook, deleteWebhook
│   ├── mixin.ts                 # prototype mixin composition helper
│   └── types.ts                 # shared TypeScript interfaces
├── handlers/
│   ├── commands/                # .gitkeep
│   ├── callbacks/               # .gitkeep
│   └── events/                  # .gitkeep
├── middlewares/                 # .gitkeep
├── services/                    # .gitkeep
├── models/                      # .gitkeep
├── utils/                       # .gitkeep
├── config/                      # .gitkeep
├── package.json                 # Bun scripts (start, dev) and minimal dependencies
├── tsconfig.json                # IDE / optional tsc --noEmit support (ignored by Bun at runtime)
└── .gitignore
```

The generated `bot.ts` uses the lightweight custom `tg/` raw Bot API wrapper (instead of a heavy framework like Telegraf) so it adapts quickly to upstream Telegram Bot API changes. It validates required env vars on startup, notifies all owner chat IDs, logs incoming updates, handles owner-only `/start`, and acks callback queries automatically.

## After installation

### Service management (systemd)

```bash
systemctl status <project-name>          # check service status
journalctl -u <project-name> -f          # tail live logs
systemctl restart <project-name>         # restart after editing bot.ts or modules
```

Bun executes `.ts` files directly — there is no compile/build step before restarting.

### Managing the webhook (webhook mode only)

```bash
./scripts/webhook-manage.sh info         # show current webhook status (getWebhookInfo)
./scripts/webhook-manage.sh set          # (re)register webhook URL, secret, and allowed_updates
./scripts/webhook-manage.sh delete       # remove webhook (e.g. before switching to polling)
./scripts/webhook-manage.sh test         # POST a test update directly to the webhook endpoint
```

### Updating the `tg/` Bot API wrapper

After pulling updates to `/opt/tgwebhooksetup`, sync the latest `templates/templateBun/tg/*.ts` modules into an existing bot project and restart its service:

```bash
sudo /opt/<project-name>/scripts/update-tgapi.sh
```

### Adding another bot on the same domain

Re-run `sudo bash bun-webhook-setup.sh` with a different project name and the same domain. The installer detects the existing nginx server block, appends a new snippet under `/etc/nginx/locations-<domain>/<project-name>.conf`, and reloads nginx without disturbing existing bots.

## Uninstalling a project

```bash
sudo bash bun-webhook-uninstall.sh <project-name>
```

The uninstaller asks you to re-type the project name to confirm, then removes in order:

1. The `systemd` service (stop, disable, remove unit file, `daemon-reload`, `reset-failed`).
2. The Telegram webhook (best-effort `deleteWebhook` call if `.env` contains a token).
3. The nginx location snippet and IP-allowlist snippet — and if no other projects remain on that domain, offers to remove the entire server block.
4. The MariaDB database and user, if applicable (asks before dropping).
5. The project directory (`.env`, `data/`, `logs/`, source files).
6. The dedicated system user and group.

It intentionally leaves nginx, certbot, Bun, `mariadb-server`, and Let's Encrypt certificates untouched. To remove an unused certificate manually:

```bash
certbot delete --cert-name <your-domain>
```

## Re-running safely

- Database provisioning uses `CREATE DATABASE IF NOT EXISTS` / `CREATE USER IF NOT EXISTS`.
- nginx include-directory wiring checks for an existing `include` directive before adding one.
- Existing server blocks for a domain are reused rather than overwritten.

## Troubleshooting

- **Certbot fails** — the script exits rather than continuing without TLS, since Telegram requires HTTPS for webhooks. Fix DNS/firewall and re-run.
- **Port already in use** — leave the port prompt blank to auto-pick a free port on `127.0.0.1`.
- **Webhook not receiving updates** — run `./scripts/webhook-manage.sh info`, then inspect `journalctl -u <project-name> -f`.
- **Verbose Telegram API logs** — set `DEBUG_TG_API=1` in `.env` and restart the service. Leave `0` for compact steady-state logs (empty `getUpdates` polls are silent).
- **MariaDB password** — auto-generated and saved only in `.env` (`chmod 600`).
- **CRLF line ending errors on Linux** — `.gitattributes` enforces LF (`\n`) for all `.sh`, `.ts`, `.json`, and `.md` files.

## Development & Branching Workflow

- **`dev`** is the active development branch. All changes, refactors, and script updates are made and tested here first.
- **`main`** is the stable release branch. Changes are merged (fast-forward) from `dev` into `main` **only after** they are tested and verified.
