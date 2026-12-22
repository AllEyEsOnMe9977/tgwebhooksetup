// cli/lib/sys.ts — Native Bun system helpers (zero Python/Node shell dependencies).

import { msg, warn } from './ui';

export interface CmdResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export function have(cmd: string): boolean {
  return Bun.which(cmd) !== null;
}

export async function run(
  cmd: string[],
  options: { cwd?: string; stdin?: string; inherit?: boolean } = {}
): Promise<CmdResult> {
  if (options.inherit) {
    const proc = Bun.spawn(cmd, {
      cwd: options.cwd,
      stdin: options.stdin !== undefined ? new Response(options.stdin) : 'inherit',
      stdout: 'inherit',
      stderr: 'inherit',
    });
    const exitCode = await proc.exited;
    return { exitCode, stdout: '', stderr: '' };
  }

  const proc = Bun.spawn(cmd, {
    cwd: options.cwd,
    stdin: options.stdin !== undefined ? new Response(options.stdin) : 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { exitCode, stdout: stdout.trim(), stderr: stderr.trim() };
}

export async function runChecked(
  cmd: string[],
  options: { cwd?: string; stdin?: string; inherit?: boolean } = {}
): Promise<CmdResult> {
  const res = await run(cmd, options);
  if (res.exitCode !== 0) {
    const detail = res.stderr || res.stdout || `exit code ${res.exitCode}`;
    throw new Error(`Command failed (${cmd.join(' ')}): ${detail}`);
  }
  return res;
}

/** Pick an ephemeral free localhost TCP port using native `Bun.listen`. */
export function pickFreePort(): number {
  const socket = Bun.listen({
    hostname: '127.0.0.1',
    port: 0,
    socket: {
      data() {},
    },
  });
  const port = socket.port;
  socket.stop(true);
  if (!port || port <= 1024) {
    throw new Error('Failed to auto-pick a free TCP port.');
  }
  return port;
}

/** Verify a specific localhost port is free by attempting a temporary bind. */
export function isPortFree(port: number): boolean {
  try {
    const socket = Bun.listen({
      hostname: '127.0.0.1',
      port,
      socket: {
        data() {},
      },
    });
    socket.stop(true);
    return true;
  } catch {
    return false;
  }
}

/** Cryptographically random alphanumeric suffix (default 6 chars). */
export function randSuffix(length: number = 6): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) {
    out += alphabet[b % alphabet.length];
  }
  return out;
}

export function genUuid(): string {
  return crypto.randomUUID();
}

export async function getDefaultHostname(): Promise<string> {
  const res = await run(['hostname', '-f']);
  if (res.exitCode === 0 && res.stdout) return res.stdout.toLowerCase();
  const shortRes = await run(['hostname']);
  return (shortRes.stdout || 'example.com').toLowerCase();
}

export async function ensureAptPackages(packages: string[]): Promise<void> {
  if (!packages.length) return;
  const missing: string[] = [];
  for (const pkg of packages) {
    const check = await run(['dpkg', '-s', pkg]);
    if (check.exitCode !== 0 || !check.stdout.includes('Status: install ok installed')) {
      missing.push(pkg);
    }
  }
  if (!missing.length) {
    msg(`System packages already installed (${packages.join(', ')}) — skipping apt-get.`);
    return;
  }
  msg(`Installing missing system packages: ${missing.join(', ')}`);
  await runChecked(['apt-get', 'update', '-qq'], { inherit: true });
  await runChecked(['apt-get', 'install', '-y', '-qq', ...missing], { inherit: true });
}

export interface VerifiedBot {
  id: number;
  username: string;
  first_name: string;
}

/** Validate a Telegram bot token live via `getMe` before touching Nginx/DB/systemd. */
export async function verifyBotToken(token: string): Promise<VerifiedBot> {
  const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
    signal: AbortSignal.timeout(8_000),
  });
  const json = (await res.json().catch(() => null)) as
    | { ok?: boolean; result?: VerifiedBot; description?: string }
    | null;
  if (!res.ok || !json?.ok || !json.result) {
    throw new Error(
      `Bot token rejected by Telegram API (${res.status}): ${json?.description || 'invalid token'}`
    );
  }
  return json.result;
}

/** Poll local /health (webhook) or systemd ActiveState (polling) after startup. */
export async function waitForServiceHealth(opts: {
  project: string;
  port?: number | null;
  timeoutMs?: number;
}): Promise<{ ok: boolean; detail: string }> {
  const deadline = Date.now() + (opts.timeoutMs ?? 6_000);

  while (Date.now() < deadline) {
    const active = await run(['systemctl', 'is-active', `${opts.project}.service`]);
    if (active.stdout === 'active') {
      if (!opts.port) {
        return { ok: true, detail: 'systemd active (polling mode)' };
      }
      try {
        const res = await fetch(`http://127.0.0.1:${opts.port}/health`, {
          signal: AbortSignal.timeout(1_500),
        });
        if (res.ok) {
          return { ok: true, detail: `HTTP ${res.status} at http://127.0.0.1:${opts.port}/health` };
        }
      } catch {
        // Server still booting — retry shortly
      }
    }
    await Bun.sleep(300);
  }

  const logs = await run(['journalctl', '-u', opts.project, '-n', '20', '--no-pager']);
  return {
    ok: false,
    detail: logs.stdout || logs.stderr || 'Service did not become healthy in time.',
  };
}

export async function ensureSystemUser(name: string): Promise<void> {
  const check = await run(['id', '-u', name]);
  if (check.exitCode === 0) return;
  msg(`Creating dedicated system user '${name}'`);
  await runChecked([
    'useradd',
    '--system',
    '--no-create-home',
    '--shell',
    '/usr/sbin/nologin',
    name,
  ]);
}

export async function removeSystemUser(name: string): Promise<void> {
  const check = await run(['id', '-u', name]);
  if (check.exitCode === 0) {
    const res = await run(['userdel', name]);
    if (res.exitCode === 0) {
      msg(`Removed system user: ${name}`);
    } else {
      warn(`Could not delete system user '${name}': ${res.stderr}`);
    }
  } else {
    warn(`No system user '${name}' found — skipping.`);
  }

  const grp = await run(['getent', 'group', name]);
  if (grp.exitCode === 0) {
    await run(['groupdel', name]);
  }
}

export function resolveBunBinary(): string {
  const candidates = ['/usr/local/bin/bun', '/root/.bun/bin/bun', process.execPath];
  for (const c of candidates) {
    if (c && Bun.file(c).size > 0) return c;
  }
  return Bun.which('bun') || '/usr/local/bin/bun';
}
