// miniapp/api.ts — Authenticated backend API for the Telegram Mini App.
// Validates `Telegram.WebApp.initData` via HMAC-SHA256 before trusting user data.

import { extractInitDataFromRequest, validateInitData } from '../tg/tgApi';
import type { TelegramAPI } from '../tg/tgApi';
import type { BotConfig } from '../config';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function handleMiniAppApi(
  req: Request,
  subPath: string,
  tg: TelegramAPI,
  config: BotConfig
): Promise<Response> {
  if (subPath === '/health' && req.method === 'GET') {
    return Response.json(
      {
        ok: true,
        miniapp: true,
        title: config.miniappTitle,
        runtime: `bun ${Bun.version}`,
        timestamp: new Date().toISOString(),
      },
      { headers: NO_STORE }
    );
  }

  // All other Mini App API routes require valid Telegram initData.
  const rawInitData = extractInitDataFromRequest(req);
  const validated = rawInitData ? validateInitData(rawInitData, config.botToken) : null;
  if (!validated) {
    return Response.json(
      { ok: false, error: 'Invalid or missing Telegram initData' },
      { status: 401, headers: NO_STORE }
    );
  }

  const user = validated.user;
  const isOwner = user ? config.ownerChatIds.includes(String(user.id)) : false;

  if (subPath === '/me' && (req.method === 'GET' || req.method === 'POST')) {
    return Response.json(
      {
        ok: true,
        user,
        chat_type: validated.chat_type ?? null,
        start_param: validated.start_param ?? null,
        auth_date: validated.auth_date,
        is_owner: isOwner,
      },
      { headers: NO_STORE }
    );
  }

  if (subPath === '/action' && req.method === 'POST') {
    let body: { message?: string; notify?: boolean } = {};
    try {
      body = (await req.json()) as { message?: string; notify?: boolean };
    } catch {
      body = {};
    }

    if (body.notify && user?.id) {
      const note = (body.message || 'Hello from your Telegram Mini App!').slice(0, 500);
      await tg.sendMessage(user.id, note);
    }

    return Response.json(
      {
        ok: true,
        userId: user?.id ?? null,
        receivedAt: new Date().toISOString(),
        notified: Boolean(body.notify && user?.id),
      },
      { headers: NO_STORE }
    );
  }

  return Response.json({ ok: false, error: 'Not Found' }, { status: 404, headers: NO_STORE });
}
