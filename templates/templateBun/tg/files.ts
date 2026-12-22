// tg/files.ts
// File extraction, forwarded detection (forward_origin + legacy), and Bun-native downloads.

import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { TelegramHttpClient } from './httpClient';
import type {
  FileInfo,
  FileInfoWithDownload,
  GetFileResult,
  TelegramMessage,
  TelegramUpdate,
} from './types';

export class TelegramFiles extends TelegramHttpClient {
  getFile(file_id: string): Promise<GetFileResult> {
    return this._call<GetFileResult>('getFile', { file_id }, false);
  }

  /** Check whether a message is forwarded (Bot API 7.0+ `forward_origin` or legacy fields). */
  isForwardedMessage(message: TelegramMessage | undefined | null): boolean {
    if (!message || typeof message !== 'object') return false;
    return Boolean(message.forward_origin || message.forward_from || message.forward_from_chat);
  }

  isForwardedUpdate(update: TelegramUpdate): boolean {
    const msg =
      update?.message ||
      update?.edited_message ||
      update?.channel_post ||
      update?.edited_channel_post;
    return this.isForwardedMessage(msg);
  }

  extractFileInfoFromMessage(message: TelegramMessage | undefined | null): FileInfo | null {
    if (!message) return null;

    if (message.document) {
      return {
        type: 'document',
        file_id: message.document.file_id,
        file_unique_id: message.document.file_unique_id ?? null,
        file_size: message.document.file_size ?? null,
        file_name: message.document.file_name ?? null,
        mime_type: message.document.mime_type ?? null,
        message_id: message.message_id,
      };
    }
    if (message.photo && Array.isArray(message.photo) && message.photo.length) {
      const largest = message.photo[message.photo.length - 1];
      return {
        type: 'photo',
        file_id: largest.file_id,
        file_unique_id: largest.file_unique_id ?? null,
        file_size: largest.file_size ?? null,
        file_name: null,
        mime_type: null,
        message_id: message.message_id,
      };
    }
    if (message.video) {
      return {
        type: 'video',
        file_id: message.video.file_id,
        file_unique_id: message.video.file_unique_id ?? null,
        file_size: message.video.file_size ?? null,
        file_name: message.video.file_name ?? null,
        mime_type: message.video.mime_type ?? null,
        message_id: message.message_id,
      };
    }
    if (message.audio) {
      return {
        type: 'audio',
        file_id: message.audio.file_id,
        file_unique_id: message.audio.file_unique_id ?? null,
        file_size: message.audio.file_size ?? null,
        file_name: message.audio.file_name ?? null,
        mime_type: message.audio.mime_type ?? null,
        message_id: message.message_id,
      };
    }
    if (message.voice) {
      return {
        type: 'voice',
        file_id: message.voice.file_id,
        file_unique_id: message.voice.file_unique_id ?? null,
        file_size: message.voice.file_size ?? null,
        file_name: null,
        mime_type: message.voice.mime_type ?? null,
        message_id: message.message_id,
      };
    }
    if (message.video_note) {
      return {
        type: 'video_note',
        file_id: message.video_note.file_id,
        file_unique_id: message.video_note.file_unique_id ?? null,
        file_size: message.video_note.file_size ?? null,
        file_name: null,
        mime_type: null,
        message_id: message.message_id,
      };
    }
    if (message.animation) {
      return {
        type: 'animation',
        file_id: message.animation.file_id,
        file_unique_id: message.animation.file_unique_id ?? null,
        file_size: message.animation.file_size ?? null,
        file_name: message.animation.file_name ?? null,
        mime_type: message.animation.mime_type ?? null,
        message_id: message.message_id,
      };
    }
    if (message.sticker) {
      const kind = message.sticker.is_video
        ? 'sticker_video'
        : message.sticker.is_animated
          ? 'sticker_animated'
          : 'sticker_static';
      return {
        type: kind,
        file_id: message.sticker.file_id,
        file_unique_id: message.sticker.file_unique_id ?? null,
        file_size: message.sticker.file_size ?? null,
        file_name: null,
        mime_type: null,
        message_id: message.message_id,
      };
    }
    return null;
  }

  async detectFileFromUpdate(
    update: TelegramUpdate,
    resolveDownload: boolean = false
  ): Promise<FileInfoWithDownload | null> {
    const msg =
      update?.message ||
      update?.edited_message ||
      update?.channel_post ||
      update?.edited_channel_post;
    const base = this.extractFileInfoFromMessage(msg);
    if (!base) return null;
    if (!resolveDownload) return base;

    const info = await this.getFile(base.file_id);
    const file_path = info?.file_path ?? null;
    const download_url = file_path ? this.getFileDownloadUrl(file_path) : null;
    return { ...base, file_path, download_url };
  }

  /** Download a Telegram file to disk using native `Bun.write`. */
  async downloadFile(filePath: string, dest: string): Promise<string> {
    const url = this.getFileDownloadUrl(filePath);
    this.logger.info(`→ [downloadFile] ${filePath} → ${dest}`);
    const res = await fetch(url, { signal: AbortSignal.timeout(this.timeoutMs) });
    if (!res.ok) {
      const msg = `Failed to download file: HTTP ${res.status}`;
      this.logger.error(msg);
      throw new Error(msg);
    }
    mkdirSync(dirname(dest), { recursive: true });
    await Bun.write(dest, res);
    this.logger.info(`← [downloadFile] Saved ${dest}`);
    return dest;
  }

  /** Download a Telegram file into memory as a Uint8Array. */
  async downloadFileBuffer(filePath: string): Promise<Uint8Array> {
    const url = this.getFileDownloadUrl(filePath);
    const res = await fetch(url, { signal: AbortSignal.timeout(this.timeoutMs) });
    if (!res.ok) {
      throw new Error(`Failed to download file: HTTP ${res.status}`);
    }
    return new Uint8Array(await res.arrayBuffer());
  }
}
