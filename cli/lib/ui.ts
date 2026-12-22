// cli/lib/ui.ts — Console helpers, readline prompts, and input validators.

import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const C = {
  ok: '\x1b[32m',
  warn: '\x1b[33m',
  err: '\x1b[31m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m',
  reset: '\x1b[0m',
};

export function msg(text: string): void {
  console.log(`${C.ok}[INFO ]${C.reset} ${text}`);
}

export function warn(text: string): void {
  console.warn(`${C.warn}[WARN ]${C.reset} ${text}`);
}

export function step(index: number, total: number, title: string): void {
  console.log(`\n${C.cyan}${C.bold}[${index}/${total}] ${title}${C.reset}`);
}

export function die(text: string, code: number = 1): never {
  console.error(`${C.err}[ERROR]${C.reset} ${text}`);
  process.exit(code);
}

export function isValidToken(token: string): boolean {
  return /^[0-9]{6,12}:[A-Za-z0-9_-]{35,}$/.test(token);
}

export function isValidDomain(domain: string): boolean {
  return /^https:\/\/[a-z0-9.-]+$/.test(domain) && !domain.endsWith('.');
}

export function isValidProjectName(name: string): boolean {
  return /^[A-Za-z0-9._-]+$/.test(name);
}

export function isValidOwnerIds(ids: string): boolean {
  if (!ids.trim()) return true;
  return /^-?[0-9]+(,-?[0-9]+)*$/.test(ids.replace(/\s+/g, ''));
}

export function normalizeRoutePath(raw: string, fallback: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const withLead = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const cleaned = withLead.replace(/\/+$/, '');
  return cleaned || fallback;
}

export function isValidRoutePath(path: string): boolean {
  return /^\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=-]*$/.test(path) && !path.includes('..');
}

export class Prompter {
  private rl: ReturnType<typeof createInterface> | null = null;

  private ensure(): ReturnType<typeof createInterface> {
    if (!this.rl) {
      this.rl = createInterface({ input: stdin, output: stdout });
    }
    return this.rl;
  }

  async ask(question: string, defaultValue?: string): Promise<string> {
    const suffix = defaultValue !== undefined && defaultValue !== '' ? ` [${defaultValue}]` : '';
    const answer = (await this.ensure().question(`${question}${suffix}: `)).trim();
    return answer || defaultValue || '';
  }

  async askYesNo(question: string, defaultYes: boolean = false): Promise<boolean> {
    const hint = defaultYes ? '(Y/n)' : '(y/N)';
    const answer = (await this.ensure().question(`${question} ${hint}: `)).trim().toLowerCase();
    if (!answer) return defaultYes;
    return answer === 'y' || answer === 'yes';
  }

  close(): void {
    this.rl?.close();
    this.rl = null;
  }
}
