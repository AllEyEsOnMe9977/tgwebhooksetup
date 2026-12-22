// server.ts — Native Bun.serve() HTTP server (zero Express dependency).
// Handles Telegram webhook verification, /health, Mini App static assets, and /api/*.

import { timingSafeEqual } from 'node:crypto';
// {{MINIAPP_START}}
import { join, resolve, sep } from 'node:path';
// {{MINIAPP_END}}
import type { TelegramAPI, TelegramUpdate } from './tg/tgApi';
import type { BotConfig } from './config';
// {{MINIAPP_START}}
import { handleMiniAppApi } from './miniapp/api';
// {{MINIAPP_END}}

function verifySecret(headerValue: string | null, expected: string): boolean {
  if (!headerValue || !expected) return false;
  const a = Buffer.from(headerValue);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// {{MINIAPP_START}}
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
// {{MINIAPP_END}}

export function startWebhookServer(
  tg: TelegramAPI,
  config: BotConfig,
  handleUpdate: (update: TelegramUpdate) => Promise<void>
) {
  // {{MINIAPP_START}}
  const miniappRoot = resolve(import.meta.dir, 'miniapp', 'public');
  const miniappPrefix = `${config.miniappPath}/`;
  const miniappApiPrefix = `${config.miniappPath}/api/`;
  // {{MINIAPP_END}}

  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: config.port,
    maxRequestBodySize: 12 * 1024 * 1024,
    async fetch(req) {
      const url = new URL(req.url);
      const pathname = url.pathname;

      // Health endpoint
      if (pathname === '/health' && (req.method === 'GET' || req.method === 'HEAD')) {
        return Response.json(
          { ok: true, mode: config.botMode, miniapp: config.miniappEnabled },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }

      // Telegram Webhook endpoint
      if (pathname === config.webhookPath && req.method === 'POST') {
        const secret = req.headers.get('x-telegram-bot-api-secret-token');
        if (!verifySecret(secret, config.secretToken)) {
          console.warn('[webhook] Rejected request with invalid secret token');
          return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
        }

        let update: TelegramUpdate;
        try {
          update = (await req.json()) as TelegramUpdate;
        } catch {
          return Response.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
        }

        // Ack immediately; process update asynchronously.
        queueMicrotask(() => {
          handleUpdate(update).catch(err => {
            console.error('[webhook] Error handling update:', err);
          });
        });
        return new Response('OK', { status: 200 });
      }

      // {{MINIAPP_START}}
      // Optional Telegram Mini App routes
      if (config.miniappEnabled) {
        if (pathname === config.miniappPath) {
          return Response.redirect(`${config.miniappPath}/`, 301);
        }

        if (pathname.startsWith(miniappApiPrefix)) {
          const subPath = pathname.slice(miniappApiPrefix.length - 1); // keeps leading '/'
          return handleMiniAppApi(req, subPath, tg, config);
        }

        if (pathname.startsWith(miniappPrefix) && (req.method === 'GET' || req.method === 'HEAD')) {
          const rel = pathname.slice(miniappPrefix.length) || 'index.html';
          if (rel.includes('\0')) {
            return new Response('Bad Request', { status: 400 });
          }

          const target = resolve(join(miniappRoot, rel));
          if (target !== miniappRoot && !target.startsWith(`${miniappRoot}${sep}`)) {
            return new Response('Forbidden', { status: 403 });
          }

          const file = Bun.file(target);
          if (!(await file.exists())) {
            return new Response('Not Found', { status: 404 });
          }

          if (rel === 'index.html') {
            const html = (await file.text()).replaceAll(
              '{{MINIAPP_TITLE}}',
              escapeHtml(config.miniappTitle)
            );
            return new Response(html, {
              headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-cache',
              },
            });
          }

          return new Response(file, {
            headers: {
              'Cache-Control': 'public, max-age=300',
            },
          });
        }
      }
      // {{MINIAPP_END}}

      return new Response('Not Found', { status: 404 });
    },
  });

  console.log(`[server] Listening on http://127.0.0.1:${server.port}`);
  console.log(`[server] Webhook: ${config.webhookUrl}`);
  if (config.miniappEnabled) {
    console.log(`[server] Mini App: ${config.miniappUrl}`);
  }
  return server;
}
