// tg/httpClient.ts
// Core Bun-native HTTP client for Telegram Bot API 10.5.
// Features: JSON & automatic multipart/form-data uploads, request timeouts,
// 429 flood-wait retries, benign 400 swallowing, exponential backoff, debug logging.

import type { Logger, TelegramAPIOptions, TelegramParams, TelegramResponseEnvelope } from './types';

export class TelegramApiError extends Error {
  readonly errorCode: number;
  readonly description: string;
  readonly method: string;
  readonly parameters?: TelegramResponseEnvelope['parameters'];

  constructor(
    method: string,
    errorCode: number,
    description: string,
    parameters?: TelegramResponseEnvelope['parameters']
  ) {
    super(`Telegram API Error ${errorCode} on [${method}]: ${description}`);
    this.name = 'TelegramApiError';
    this.method = method;
    this.errorCode = errorCode;
    this.description = description;
    this.parameters = parameters;
  }
}

interface BinaryWrapper {
  filename: string;
  data: Blob | Uint8Array | ArrayBuffer;
  contentType?: string;
}

function isBinaryWrapper(value: unknown): value is BinaryWrapper {
  return (
    typeof value === 'object' &&
    value !== null &&
    'filename' in value &&
    'data' in value &&
    typeof (value as BinaryWrapper).filename === 'string'
  );
}

function isBinaryValue(value: unknown): boolean {
  return (
    value instanceof Blob ||
    value instanceof Uint8Array ||
    value instanceof ArrayBuffer ||
    isBinaryWrapper(value)
  );
}

function toBlob(value: unknown): { blob: Blob; filename?: string } {
  if (isBinaryWrapper(value)) {
    const raw = value.data;
    const blob =
      raw instanceof Blob
        ? raw
        : new Blob([raw instanceof ArrayBuffer ? raw : new Uint8Array(raw)], {
            type: value.contentType || 'application/octet-stream',
          });
    return { blob, filename: value.filename };
  }
  if (value instanceof Blob) {
    const name = value instanceof File ? value.name : undefined;
    return { blob: value, filename: name };
  }
  if (value instanceof Uint8Array) {
    return { blob: new Blob([new Uint8Array(value)]), filename: 'file.bin' };
  }
  if (value instanceof ArrayBuffer) {
    return { blob: new Blob([value]), filename: 'file.bin' };
  }
  throw new TypeError('Unsupported binary payload');
}

function stripUndefined(data: TelegramParams): TelegramParams {
  const out: TelegramParams = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function isBenignBadRequest(method: string, description: string): 'callback' | 'edit' | null {
  if (method === 'answerCallbackQuery' && /query is too old|query ID is invalid/i.test(description)) {
    return 'callback';
  }
  if (
    (method === 'editMessageText' ||
      method === 'editMessageCaption' ||
      method === 'editMessageReplyMarkup' ||
      method === 'editEphemeralMessageText' ||
      method === 'editEphemeralMessageCaption' ||
      method === 'editEphemeralMessageReplyMarkup') &&
    /message is not modified/i.test(description)
  ) {
    return 'edit';
  }
  return null;
}

function isTransientNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === 'TimeoutError') return true;
  return /ECONNRESET|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|ConnectionRefused|FailedToOpenSocket|Unable to connect/i.test(
    err.message
  );
}

export class TelegramHttpClient {
  protected readonly botToken: string;
  protected readonly apiBaseUrl: string;
  protected readonly API_URL: string;
  protected readonly logger: Logger;
  protected readonly debug: boolean;
  protected readonly timeoutMs: number;
  protected readonly maxRetries: number;

  constructor(botToken: string, options: TelegramAPIOptions = {}) {
    if (!botToken) throw new Error('Bot token is required');
    this.botToken = botToken;
    this.apiBaseUrl = (options.apiBaseUrl || 'https://api.telegram.org').replace(/\/+$/, '');
    this.API_URL = `${this.apiBaseUrl}/bot${botToken}`;
    this.logger = options.logger ?? console;
    this.timeoutMs = options.timeoutMs ?? 35_000;
    this.maxRetries = options.maxRetries ?? 3;

    const debugEnv =
      typeof Bun !== 'undefined' ? Bun.env.DEBUG_TG_API : process.env.DEBUG_TG_API;
    this.debug = debugEnv === '1' || debugEnv === 'true';
  }

  /** Build a public download URL for a resolved Telegram `file_path`. */
  getFileDownloadUrl(filePath: string): string {
    return `${this.apiBaseUrl}/file/bot${this.botToken}/${filePath.replace(/^\/+/, '')}`;
  }

  /** Public escape hatch to call any Bot API method directly (future-proof). */
  call<T = unknown>(method: string, data: TelegramParams = {}, isPost: boolean = true): Promise<T> {
    return this._call<T>(method, data, isPost);
  }

  /** Compact single-line JSON for readable journald logs. */
  protected _compactPayload(value: unknown, maxLen: number = 300): string {
    if (value === undefined) return '';
    let str: string;
    try {
      str = JSON.stringify(value, (_k, v) => (isBinaryValue(v) ? '[binary]' : v));
    } catch {
      str = String(value);
    }
    return str.length > maxLen ? `${str.slice(0, maxLen)}…(${str.length} chars)` : str;
  }

  /** Generic GET/POST/multipart wrapper with retry, timeout, flood-wait & logging. */
  protected async _call<T = unknown>(
    method: string,
    data: TelegramParams = {},
    isPost: boolean = true
  ): Promise<T> {
    const clean = stripUndefined(data);
    const url = `${this.API_URL}/${method}`;
    const hasBinary = isPost && Object.values(clean).some(isBinaryValue);
    let networkAttempts = 0;

    // Auto-extend timeout for long-polling getUpdates.
    const pollSec = method === 'getUpdates' ? Number(clean.timeout ?? 0) : 0;
    const effectiveTimeoutMs = Math.max(this.timeoutMs, (pollSec + 15) * 1_000);

    let requestUrl = url;
    let baseInit: RequestInit;

    if (!isPost) {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(clean)) {
        qs.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
      }
      const query = qs.toString();
      if (query) requestUrl = `${url}?${query}`;
      baseInit = { method: 'GET' };
    } else if (hasBinary) {
      const form = new FormData();
      for (const [k, v] of Object.entries(clean)) {
        if (isBinaryValue(v)) {
          const { blob, filename } = toBlob(v);
          if (filename) form.append(k, blob, filename);
          else form.append(k, blob);
        } else if (typeof v === 'object' && v !== null) {
          form.append(k, JSON.stringify(v));
        } else {
          form.append(k, String(v));
        }
      }
      baseInit = { method: 'POST', body: form };
    } else {
      baseInit = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(clean),
      };
    }

    while (true) {
      try {
        if (this.debug) {
          this.logger.info(`→ [${method}]`, {
            url: requestUrl.replace(this.botToken, '<TOKEN>'),
            payload: this._compactPayload(clean, 2000),
          });
        } else if (method !== 'getUpdates') {
          this.logger.info(`→ [${method}]`, this._compactPayload(clean));
        }

        const res = await fetch(requestUrl, {
          ...baseInit,
          signal: AbortSignal.timeout(effectiveTimeoutMs),
        });
        const text = await res.text().catch(() => null);

        let json: TelegramResponseEnvelope<T>;
        try {
          json = text
            ? (JSON.parse(text) as TelegramResponseEnvelope<T>)
            : ({ ok: false } as TelegramResponseEnvelope<T>);
        } catch {
          throw new Error(`Invalid JSON response (${res.status}) on [${method}]: ${text?.slice(0, 200)}`);
        }

        // ---------- HTTP-level errors ----------
        if (!res.ok) {
          const code = json?.error_code ?? res.status;
          const desc = json?.description || res.statusText || '';

          if (res.status === 429) {
            const retryAfter =
              json?.parameters?.retry_after ||
              Number.parseInt(res.headers.get('retry-after') || '', 10) ||
              1;
            this.logger.warn(`← [${method}] Rate limited (429). Retrying in ${retryAfter}s`);
            await Bun.sleep(retryAfter * 1_000);
            continue;
          }

          const benign = res.status === 400 ? isBenignBadRequest(method, desc) : null;
          if (benign === 'callback') {
            this.logger.warn(`← [${method}] Stale callback (ignored): ${desc}`);
            return true as unknown as T;
          }
          if (benign === 'edit') {
            this.logger.info(`← [${method}] No-op edit (ignored)`);
            return (json?.result ?? true) as T;
          }

          this.logger.error(`← [${method}] HTTP ${res.status}`, { description: desc });
          throw new TelegramApiError(method, code, desc, json?.parameters);
        }

        // ---------- Bot API errors (ok:false with HTTP 200) ----------
        if (json.ok === false) {
          const code = json.error_code ?? 400;
          const desc = json.description || '';

          if (json.parameters?.retry_after) {
            const wait = json.parameters.retry_after;
            this.logger.warn(`← [${method}] Flood wait ${wait}s`, { code, desc });
            await Bun.sleep(wait * 1_000);
            continue;
          }

          const benign = code === 400 ? isBenignBadRequest(method, desc) : null;
          if (benign === 'callback') {
            this.logger.warn(`← [${method}] Stale callback (ignored): ${desc}`);
            return true as unknown as T;
          }
          if (benign === 'edit') {
            this.logger.info(`← [${method}] No-op edit (ignored)`);
            return (json?.result ?? true) as T;
          }

          this.logger.error(`← [${method}] API error ${code}`, { description: desc });
          throw new TelegramApiError(method, code, desc, json.parameters);
        }

        if (this.debug) {
          this.logger.info(`← [${method}] OK`, this._compactPayload(json.result, 2000));
        } else if (method === 'getUpdates') {
          const count = Array.isArray(json.result) ? json.result.length : 0;
          if (count > 0) this.logger.info(`← [getUpdates] ${count} update(s)`);
        } else {
          this.logger.info(`← [${method}] OK`, this._compactPayload(json.result));
        }
        return json.result as T;
      } catch (err: unknown) {
        if (err instanceof TelegramApiError) throw err;
        if (isTransientNetworkError(err) && networkAttempts < this.maxRetries) {
          const backoff = 2 ** networkAttempts * 1_000;
          networkAttempts++;
          const msg = err instanceof Error ? err.message : String(err);
          this.logger.warn(
            `*** Network error on [${method}]: ${msg}. Retry #${networkAttempts} in ${backoff}ms`
          );
          await Bun.sleep(backoff);
          continue;
        }
        this.logger.error(`*** Failed [${method}]`, err);
        throw err;
      }
    }
  }
}
