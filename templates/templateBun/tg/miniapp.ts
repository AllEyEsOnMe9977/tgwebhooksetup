// tg/miniapp.ts
// Telegram Mini App `initData` validation (HMAC-SHA256 + third-party Ed25519).
// Source: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app

import { createHmac, timingSafeEqual } from 'node:crypto';
import type { ValidatedInitData, WebAppChat, WebAppUser } from './types';

/** Official Telegram Ed25519 public keys (hex) for third-party initData validation. */
export const TELEGRAM_ED25519_PUBLIC_KEY_PROD =
  'e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';
export const TELEGRAM_ED25519_PUBLIC_KEY_TEST =
  '40055058a4ee38156a06562e52eece92a771bcd8346a8c4615cb7376eddf72ec';

export interface ValidateInitDataOptions {
  /** Maximum allowed age of `auth_date` in seconds. Default: 86400 (24h). Set 0 to disable. */
  maxAgeSec?: number;
  /** Override current unix time (seconds) for deterministic testing. */
  nowSec?: number;
}

export interface ValidateThirdPartyOptions extends ValidateInitDataOptions {
  /** Use Telegram test environment Ed25519 public key. Default: false. */
  testEnv?: boolean;
  /** Override Ed25519 raw public key hex (for deterministic unit tests). */
  publicKeyHex?: string;
}

function parseValidatedFields(raw: string, search: URLSearchParams): ValidatedInitData | null {
  const params: Record<string, string> = {};
  for (const [k, v] of search.entries()) {
    params[k] = v;
  }

  const authDate = Number.parseInt(params.auth_date ?? '', 10);
  if (!Number.isFinite(authDate) || authDate <= 0) return null;

  let user: WebAppUser | undefined;
  let receiver: WebAppUser | undefined;
  let chat: WebAppChat | undefined;

  try {
    if (params.user) user = JSON.parse(params.user) as WebAppUser;
    if (params.receiver) receiver = JSON.parse(params.receiver) as WebAppUser;
    if (params.chat) chat = JSON.parse(params.chat) as WebAppChat;
  } catch {
    return null;
  }

  return {
    auth_date: authDate,
    query_id: params.query_id,
    user,
    receiver,
    chat,
    chat_type: params.chat_type,
    chat_instance: params.chat_instance,
    start_param: params.start_param,
    chat_join_request_query_id: params.chat_join_request_query_id,
    can_send_after: params.can_send_after ? Number.parseInt(params.can_send_after, 10) : undefined,
    hash: params.hash,
    signature: params.signature,
    raw,
    params,
  };
}

function isFresh(authDate: number, options?: ValidateInitDataOptions): boolean {
  const maxAge = options?.maxAgeSec ?? 86_400;
  if (maxAge <= 0) return true;
  const nowSec = options?.nowSec ?? Math.floor(Date.now() / 1_000);
  return nowSec - authDate <= maxAge && authDate - nowSec <= 60;
}

/**
 * Verify Mini App `initData` on your own bot backend using HMAC-SHA256.
 * Returns parsed `ValidatedInitData` if authentic and fresh, otherwise `null`.
 */
export function validateInitData(
  initData: string,
  botToken: string,
  options: ValidateInitDataOptions = {}
): ValidatedInitData | null {
  if (!initData || !botToken) return null;
  const search = new URLSearchParams(initData);
  const hash = search.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return null;

  const entries: Array<[string, string]> = [];
  for (const [k, v] of search.entries()) {
    if (k !== 'hash') entries.push([k, v]);
  }
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expectedHex = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const receivedBuf = Buffer.from(hash, 'hex');
  if (expectedBuf.length !== receivedBuf.length || !timingSafeEqual(expectedBuf, receivedBuf)) {
    return null;
  }

  const parsed = parseValidatedFields(initData, search);
  if (!parsed || !isFresh(parsed.auth_date, options)) return null;
  return parsed;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = Number.parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const bin = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/**
 * Verify Mini App `initData` for third-party services without sharing the bot token.
 * Uses Ed25519 signature verification via Web Crypto (`crypto.subtle`).
 */
export async function validateInitDataThirdParty(
  initData: string,
  botId: number | string,
  options: ValidateThirdPartyOptions = {}
): Promise<ValidatedInitData | null> {
  if (!initData || !botId) return null;
  const search = new URLSearchParams(initData);
  const signatureB64 = search.get('signature');
  if (!signatureB64) return null;

  const entries: Array<[string, string]> = [];
  for (const [k, v] of search.entries()) {
    if (k !== 'hash' && k !== 'signature') entries.push([k, v]);
  }
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const dataCheckString = `${botId}:WebAppData\n${entries.map(([k, v]) => `${k}=${v}`).join('\n')}`;

  try {
    const keyHex =
      options.publicKeyHex ??
      (options.testEnv ? TELEGRAM_ED25519_PUBLIC_KEY_TEST : TELEGRAM_ED25519_PUBLIC_KEY_PROD);
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      hexToBytes(keyHex),
      { name: 'Ed25519' },
      false,
      ['verify']
    );
    const ok = await crypto.subtle.verify(
      { name: 'Ed25519' },
      cryptoKey,
      base64UrlToBytes(signatureB64),
      new TextEncoder().encode(dataCheckString)
    );
    if (!ok) return null;
  } catch {
    return null;
  }

  const parsed = parseValidatedFields(initData, search);
  if (!parsed || !isFresh(parsed.auth_date, options)) return null;
  return parsed;
}

/**
 * Extract raw `initData` from a Request:
 *   1. `Authorization: tma <raw>`
 *   2. `X-Telegram-Init-Data: <raw>`
 *   3. `?initData=<raw>`
 */
export function extractInitDataFromRequest(req: Request): string | null {
  const auth = req.headers.get('authorization');
  if (auth && auth.toLowerCase().startsWith('tma ')) {
    const val = auth.slice(4).trim();
    if (val) return val;
  }
  const header = req.headers.get('x-telegram-init-data')?.trim();
  if (header) return header;

  const query = new URL(req.url).searchParams.get('initData')?.trim();
  return query || null;
}
