# Telegram Mini App Architecture & Security Guide

Every webhook project provisioned with `--miniapp` serves its Mini App from the **same single Bun 1.5 process** (`Bun.serve()` in `server.ts`) behind Nginx HTTPS.

---

## 1. Routing & Nginx Isolation

```text
https://<domain><WEBHOOK_PATH>       → Nginx (optional Telegram IP allowlist) → 127.0.0.1:<PORT>
https://<domain><MINIAPP_PATH>       → 301 redirect → <MINIAPP_PATH>/
https://<domain><MINIAPP_PATH>/      → Public static UI (miniapp/public/*)
https://<domain><MINIAPP_PATH>/api/* → Authenticated JSON/multipart API (miniapp/api.ts)
```

Nginx sets WebView-safe headers specifically on `location ^~ <MINIAPP_PATH>/`:
- `Content-Security-Policy: ... frame-ancestors https://web.telegram.org https://*.telegram.org;`
- `client_max_body_size 10m;` (Bun `server.ts` uses `maxRequestBodySize: 12 * 1024 * 1024`)
- No Telegram IP restriction on Mini App routes (users connect from mobile/desktop IPs).

---

## 2. Mandatory Authentication (`initData`)

**Never trust `window.Telegram.WebApp.initDataUnsafe` on the backend.**
Always send raw `window.Telegram.WebApp.initData` in `X-Telegram-Init-Data` (or `Authorization: tma <raw>`), and verify on every non-health API route:

```ts
import { extractInitDataFromRequest, validateInitData } from '../tg/tgApi';

const raw = extractInitDataFromRequest(req);
const session = raw ? validateInitData(raw, config.botToken, { maxAgeSec: 86_400 }) : null;
if (!session?.user?.id) {
  return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
}
const userId = String(session.user.id);
```

### Channel / Group Posting RBAC
Whenever a Mini App endpoint triggers bot actions in a channel or group:
1. Allow private DM (`targetChatId === userId`).
2. Otherwise verify `tg.getChatMember(targetChatId, Number(userId))` returns `creator` or `administrator` (or allow `config.ownerChatIds`).

---

## 3. Frontend Best Practices (`miniapp/public/`)

- Include `<script src="https://telegram.org/js/telegram-web-app.js"></script>`.
- Call `tg.ready()` and `tg.expand()` on load.
- Use relative API URLs (`./api/...`) so the Mini App works at any `<MINIAPP_PATH>`.
- Style with Telegram theme CSS vars (`--tg-theme-bg-color`, `--tg-theme-secondary-bg-color`, `--tg-theme-text-color`, `--tg-theme-hint-color`, `--tg-theme-button-color`, `--tg-theme-button-text-color`).
- Respect Bot API 8.0+ safe-area insets:
  ```js
  const top = (tg.safeAreaInset?.top || 0) + (tg.contentSafeAreaInset?.top || 0);
  const bottom = tg.safeAreaInset?.bottom || 0;
  ```
- Register/update the chat menu button automatically on startup via `tg.setChatMenuButton(...)` (or `bun run webhook:menu` / `bun run scripts/webhook-manage.ts menu set`).

---

## 4. Handling File Uploads (Reuse `file_id`)

1. Accept `multipart/form-data` in `POST <MINIAPP_PATH>/api/media/upload`.
2. Enforce size limits (<= 10 MB via Nginx).
3. Send to the authenticated user's DM (`disable_notification: true`) using `tg.sendPhoto/Video/Document/Audio/Voice/Animation(userId, file)` — `httpClient.ts` handles `FormData` automatically.
4. Extract `file_id` via `tg.extractFileInfoFromMessage(sentMsg)` and store it in SQLite/MariaDB for instant reuse across channels, groups, and Rich Messages (`tg://photo?id=<alias>`).

---

## 5. Fast Live Smoke Test (HMAC-Signed `initData`)

```bash
bun -e '
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
const env = readFileSync(".env", "utf8");
const token = env.match(/^TELEGRAM_BOT_TOKEN=(.+)$/m)![1].trim();
const base = env.match(/^WEBHOOK_DOMAIN=(.+)$/m)![1].trim() + env.match(/^MINIAPP_PATH=(.+)$/m)![1].trim();
const p = { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 1, first_name: "Test" }) };
const check = Object.entries(p).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0).map(([k,v]) => `${k}=${v}`).join("\n");
const secret = createHmac("sha256", "WebAppData").update(token).digest();
const hash = createHmac("sha256", secret).update(check).digest("hex");
const init = new URLSearchParams({ ...p, hash }).toString();
const r = await fetch(`${base}/api/me`, { method: "POST", headers: { "X-Telegram-Init-Data": init } });
console.log(r.status, await r.text());
'
```
