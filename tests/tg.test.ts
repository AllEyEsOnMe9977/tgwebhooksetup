// tests/tg.test.ts — Deterministic unit tests (zero live network, zero real tokens).
import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it } from 'bun:test';
import {
  ALL_ALLOWED_UPDATES,
  InlineKeyboard,
  ReplyKeyboard,
  TelegramAPI,
  TelegramApiError,
  forceReply,
  removeKeyboard,
  validateInitData,
  validateInitDataThirdParty,
} from '../templates/templateBun/tg/tgApi';
import {
  buildProjectSnippet,
  insertLocationsInclude,
  removeLocationsInclude,
} from '../cli/lib/nginx';
import { buildAgentsMd, buildEnvContent } from '../cli/lib/scaffold';

const FAKE_TOKEN = '123456789:TEST_TOKEN_ABCDEFGHIJKLMNOPQRSTUVWXYZ12345';

function signInitData(params: Record<string, string>, token: string): string {
  const entries = Object.entries(params).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const check = entries.map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = createHmac('sha256', secret).update(check).digest('hex');
  const qs = new URLSearchParams({ ...params, hash });
  return qs.toString();
}

describe('Telegram Mini App initData validation', () => {
  const nowSec = 1_760_000_000;

  it('validates authentic HMAC-SHA256 initData and parses user/fields', () => {
    const raw = signInitData(
      {
        auth_date: String(nowSec - 30),
        query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
        start_param: 'ref_42',
        chat_join_request_query_id: 'cjr_99',
        user: JSON.stringify({ id: 42, first_name: 'Alice', username: 'alice' }),
      },
      FAKE_TOKEN
    );

    const parsed = validateInitData(raw, FAKE_TOKEN, { nowSec });
    expect(parsed).not.toBeNull();
    expect(parsed?.user?.id).toBe(42);
    expect(parsed?.user?.username).toBe('alice');
    expect(parsed?.start_param).toBe('ref_42');
    expect(parsed?.chat_join_request_query_id).toBe('cjr_99');
  });

  it('rejects tampered initData hash', () => {
    const raw = signInitData(
      { auth_date: String(nowSec), user: JSON.stringify({ id: 42, first_name: 'Alice' }) },
      FAKE_TOKEN
    );
    const tampered = raw.replace('Alice', 'Mallory');
    expect(validateInitData(tampered, FAKE_TOKEN, { nowSec })).toBeNull();
  });

  it('rejects expired auth_date', () => {
    const raw = signInitData({ auth_date: String(nowSec - 100_000) }, FAKE_TOKEN);
    expect(validateInitData(raw, FAKE_TOKEN, { nowSec, maxAgeSec: 86_400 })).toBeNull();
  });

  it('validates third-party Ed25519 signature and rejects tampered payload', async () => {
    const keyPair = (await crypto.subtle.generateKey(
      { name: 'Ed25519' },
      true,
      ['sign', 'verify']
    )) as unknown as CryptoKeyPair;

    const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', keyPair.publicKey));
    const pubHex = [...rawPub].map(b => b.toString(16).padStart(2, '0')).join('');

    const botId = 123456789;
    const fields = {
      auth_date: String(nowSec - 10),
      user: JSON.stringify({ id: 7, first_name: 'Bob' }),
    };
    const dataCheck = `${botId}:WebAppData\nauth_date=${fields.auth_date}\nuser=${fields.user}`;
    const sigBuf = new Uint8Array(
      await crypto.subtle.sign({ name: 'Ed25519' }, keyPair.privateKey, new TextEncoder().encode(dataCheck))
    );
    const sigB64Url = Buffer.from(sigBuf)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const initData = new URLSearchParams({ ...fields, signature: sigB64Url }).toString();
    const ok = await validateInitDataThirdParty(initData, botId, { nowSec, publicKeyHex: pubHex });
    expect(ok?.user?.first_name).toBe('Bob');

    const bad = await validateInitDataThirdParty(initData.replace('Bob', 'Eve'), botId, {
      nowSec,
      publicKeyHex: pubHex,
    });
    expect(bad).toBeNull();
  });
});

describe('Keyboard builders', () => {
  it('builds InlineKeyboard with webApp, copyText, text, and url', () => {
    const markup = new InlineKeyboard()
      .webApp('Open App', 'https://example.com/app/')
      .row()
      .text('Ping', 'ping')
      .copyText('Copy', 'CODE123')
      .url('Docs', 'https://core.telegram.org/bots/api')
      .build();

    expect(markup.inline_keyboard.length).toBe(2);
    expect(markup.inline_keyboard[0][0].web_app?.url).toBe('https://example.com/app/');
    expect(markup.inline_keyboard[1][1].copy_text?.text).toBe('CODE123');
  });

  it('builds ReplyKeyboard, removeKeyboard, and forceReply', () => {
    const rk = new ReplyKeyboard().text('Hi').contact('Share Phone').build();
    expect(rk.resize_keyboard).toBe(true);
    expect(rk.keyboard[0][1].request_contact).toBe(true);
    expect(removeKeyboard(true)).toEqual({ remove_keyboard: true, selective: true });
    expect(forceReply({ selective: true })).toEqual({ force_reply: true, selective: true });
  });
});

describe('TelegramAPI HTTP client & Bot API 10.5 helpers', () => {
  const originalFetch = globalThis.fetch;
  const silentLogger = { info: () => {}, warn: () => {}, error: () => {} };

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('exposes all 29 Bot API 10.5 update types', () => {
    expect(ALL_ALLOWED_UPDATES.length).toBe(29);
    expect(ALL_ALLOWED_UPDATES).toContain('guest_message');
    expect(ALL_ALLOWED_UPDATES).toContain('widget_query');
    expect(ALL_ALLOWED_UPDATES).toContain('shared_widget_query');
    expect(ALL_ALLOWED_UPDATES).toContain('managed_bot');
    expect(ALL_ALLOWED_UPDATES).toContain('subscription');
    expect(ALL_ALLOWED_UPDATES).toContain('stopped_message_generation');
  });

  it('sends JSON POST and switches automatically to multipart FormData for Blob uploads', async () => {
    let seenContentType = '';
    let seenBody: unknown = null;

    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      seenContentType = headers.get('content-type') || '';
      seenBody = init?.body;
      return new Response(JSON.stringify({ ok: true, result: { message_id: 10 } }), { status: 200 });
    }) as unknown as typeof fetch;

    const tg = new TelegramAPI(FAKE_TOKEN, { logger: silentLogger });
    await tg.sendMessage(1, 'hello');
    expect(seenContentType).toBe('application/json');
    expect(JSON.parse(String(seenBody))).toEqual({ chat_id: 1, text: 'hello' });

    await tg.sendPhoto(1, new Blob(['fake-png'], { type: 'image/png' }), { caption: 'pic' });
    expect(seenBody instanceof FormData).toBe(true);
    expect((seenBody as FormData).get('caption')).toBe('pic');
  });

  it('swallows benign 400 errors and throws TelegramApiError on real errors', async () => {
    let callNum = 0;
    globalThis.fetch = (async () => {
      callNum++;
      if (callNum === 1) {
        return new Response(
          JSON.stringify({ ok: false, error_code: 400, description: 'Bad Request: query is too old' }),
          { status: 400 }
        );
      }
      if (callNum === 2) {
        return new Response(
          JSON.stringify({ ok: false, error_code: 400, description: 'Bad Request: message is not modified' }),
          { status: 400 }
        );
      }
      return new Response(
        JSON.stringify({ ok: false, error_code: 403, description: 'Forbidden: bot was blocked' }),
        { status: 403 }
      );
    }) as unknown as typeof fetch;

    const tg = new TelegramAPI(FAKE_TOKEN, { logger: silentLogger });
    expect(await tg.answerCallbackQuery('old')).toBe(true);
    expect(await tg.editMessageText(1, 2, 'same')).toBe(true);
    expect(tg.sendMessage(1, 'blocked')).rejects.toBeInstanceOf(TelegramApiError);
  });

  it('extracts file info and detects both forward_origin and legacy forwards', () => {
    const tg = new TelegramAPI(FAKE_TOKEN, { logger: silentLogger });
    expect(tg.isForwardedMessage({ message_id: 1, forward_origin: { type: 'user' } })).toBe(true);
    expect(tg.isForwardedMessage({ message_id: 2, forward_from: { id: 1, is_bot: false, first_name: 'A' } })).toBe(true);
    expect(tg.isForwardedMessage({ message_id: 3, text: 'hi' })).toBe(false);

    const file = tg.extractFileInfoFromMessage({
      message_id: 5,
      photo: [
        { file_id: 'small', width: 100 },
        { file_id: 'large', file_unique_id: 'u1', file_size: 999, width: 1200 },
      ],
    });
    expect(file).toEqual({
      type: 'photo',
      file_id: 'large',
      file_unique_id: 'u1',
      file_size: 999,
      file_name: null,
      mime_type: null,
      message_id: 5,
    });
  });
});

describe('Nginx brace-depth include parser', () => {
  const incDir = '/etc/nginx/locations-example.com';

  it('inserts include right after marker comment (idempotent)', () => {
    const src = `server {\n    listen 443 ssl;\n    # --- BOT LOCATIONS ---\n    location / { return 404; }\n}\n`;
    const once = insertLocationsInclude(src, incDir);
    expect(once).toContain(`include ${incDir}/*.conf;`);
    expect(insertLocationsInclude(once, incDir)).toBe(once);
    expect(removeLocationsInclude(once, incDir)).not.toContain(`include ${incDir}/*.conf;`);
  });

  it('handles Certbot-style config with listen 443 at bottom of server block', () => {
    const src = `server {
    server_name app.example.com;
    location / {
        proxy_pass http://127.0.0.1:3000;
    }
    listen 443 ssl; # managed by Certbot
    ssl_certificate /etc/letsencrypt/live/app.example.com/fullchain.pem;
}
server {
    listen 80;
    server_name app.example.com;
    return 301 https://$host$request_uri;
}
`;
    const updated = insertLocationsInclude(src, incDir);
    const sslClose = updated.indexOf('}\nserver {\n    listen 80;');
    const incIdx = updated.indexOf(`include ${incDir}/*.conf;`);
    expect(incIdx).toBeGreaterThan(0);
    expect(incIdx).toBeLessThan(sslClose);
    expect(removeLocationsInclude(updated, incDir).trim()).toBe(src.trim());
  });

  it('ignores braces inside comments and quotes', () => {
    const src = `server {
    listen 443 ssl http2;
    # comment with fake closing brace }
    add_header X-Note "value {with} braces";
    location / {
        proxy_pass http://127.0.0.1:8081;
    }
}
`;
    const updated = insertLocationsInclude(src, incDir);
    expect(updated.endsWith(`    include ${incDir}/*.conf;\n}\n`)).toBe(true);
  });

  it('builds snippet with webhook allowlist and public Mini App location', () => {
    const snippet = buildProjectSnippet({
      project: 'demo',
      webhookPath: '/demo_abc123',
      port: 43210,
      allowlistFile: '/etc/nginx/snippets/demo-telegram_allowlist.conf',
      miniappEnabled: true,
      miniappPath: '/demo-app',
    });
    expect(snippet).toContain('location = /demo_abc123 {');
    expect(snippet).toContain('include /etc/nginx/snippets/demo-telegram_allowlist.conf;');
    expect(snippet).toContain('location = /demo-app {');
    expect(snippet).toContain('location ^~ /demo-app/ {');
    expect(snippet).toContain('frame-ancestors https://web.telegram.org https://*.telegram.org;');
  });
});

describe('Scaffold generators', () => {
  it('generates project AGENTS.md and .env consistently for webhook+miniapp+sqlite', () => {
    const cfg = {
      repoRoot: '/opt/tgwebhooksetup',
      bunBin: '/usr/local/bin/bun',
      project: 'client-bot',
      projectDir: '/opt/client-bot',
      botMode: 'webhook' as const,
      botToken: FAKE_TOKEN,
      secretToken: 'sec-123',
      ownerChatIds: '42',
      webhookDomain: 'https://bot.example.com',
      webhookPath: '/client-bot_abc123',
      port: 44123,
      miniappEnabled: true,
      miniappPath: '/client-app',
      miniappTitle: 'Client App',
      miniappSetMenuButton: true,
      dbType: 'sqlite' as const,
      dbName: '',
      dbUser: '',
      dbPass: '',
    };
    const md = buildAgentsMd(cfg);
    expect(md).toContain('# AGENTS.md — client-bot');
    expect(md).toContain('docs/TG_API.md');
    expect(md).toContain('docs/MINIAPP.md');
    expect(md).toContain('https://bot.example.com/client-app/');
    expect(md).toContain('bun run webhook:status');

    const env = buildEnvContent(cfg);
    expect(env).toContain('MINIAPP_ENABLED=1');
    expect(env).toContain('DB_FILE=./data/client-bot.sqlite3');
  });

  it('omits Mini App docs pointer in polling+mariadb mode', () => {
    const cfg = {
      repoRoot: '/opt/tgwebhooksetup',
      bunBin: '/usr/local/bin/bun',
      project: 'poller',
      projectDir: '/opt/poller',
      botMode: 'polling' as const,
      botToken: FAKE_TOKEN,
      secretToken: '',
      ownerChatIds: '',
      webhookDomain: '',
      webhookPath: '',
      port: null,
      miniappEnabled: false,
      miniappPath: '',
      miniappTitle: '',
      miniappSetMenuButton: false,
      dbType: 'mariadb' as const,
      dbName: 'poller_db',
      dbUser: 'poller_user',
      dbPass: 'secret',
    };
    const md = buildAgentsMd(cfg);
    expect(md).not.toContain('docs/MINIAPP.md');
    expect(md).toContain('poller_db');
    const env = buildEnvContent(cfg);
    expect(env).toContain('DB_HOST=127.0.0.1');
    expect(env).toContain('DB_NAME=poller_db');
  });
});
