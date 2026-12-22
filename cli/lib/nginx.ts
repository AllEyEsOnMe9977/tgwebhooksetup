// cli/lib/nginx.ts — Brace-depth Nginx parser, webhook + Mini App snippet writer,
// Certbot TLS bootstrapper, and symmetric teardown.

import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { msg, warn, type Prompter } from './ui';
import { have, run, runChecked } from './sys';

export const NGINX_SITES_AVAILABLE = '/etc/nginx/sites-available';
export const NGINX_SITES_ENABLED = '/etc/nginx/sites-enabled';
export const NGINX_SNIPPETS = '/etc/nginx/snippets';
export const RENEWAL_HOOK_PATH = '/etc/letsencrypt/renewal-hooks/post/reload-nginx.sh';

export function locationsDirFor(domain: string): string {
  return `/etc/nginx/locations-${domain}`;
}

export function allowlistPathFor(project: string): string {
  return join(NGINX_SNIPPETS, `${project}-telegram_allowlist.conf`);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Pure, testable brace-depth Nginx parser.
 * Inserts `include <includeDir>/*.conf;` into the HTTPS (`listen 443`) server block,
 * whether `listen 443` appears at the top OR bottom (Certbot style).
 * Handles `#` comments and quoted strings without miscounting braces.
 */
export function insertLocationsInclude(content: string, includeDir: string): string {
  const incDirective = `include ${includeDir}/*.conf;`;
  if (content.includes(incDirective)) return content;

  // 1. Prefer explicit marker comment if present.
  const markerRe = /^([ \t]*#\s*---\s*(?:BOT|WEBHOOK)\s+LOCATIONS\s*---[^\n]*\n)/m;
  if (markerRe.test(content)) {
    return content.replace(markerRe, `$1    ${incDirective}\n`);
  }

  // 2. Prefer right before `location / { return 404; }`.
  const loc404Re = /^([ \t]*)(location[ \t]+\/[ \t]*\{[ \t]*return[ \t]+404;[ \t]*\})/m;
  if (loc404Re.test(content)) {
    return content.replace(loc404Re, `$1${incDirective}\n$1$2`);
  }

  // 3. Scan top-level `server { ... }` blocks with quote/comment-aware brace tracking.
  interface BlockSpan {
    openBrace: number;
    closeBrace: number;
    body: string;
  }
  const serverBlocks: BlockSpan[] = [];

  let i = 0;
  let depth = 0;
  let inComment = false;
  let quote: string | null = null;
  let activeServerOpen = -1;

  while (i < content.length) {
    const ch = content[i];

    if (inComment) {
      if (ch === '\n') inComment = false;
      i++;
      continue;
    }

    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }

    if (ch === '#') {
      inComment = true;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      i++;
      continue;
    }

    if (depth === 0 && content.startsWith('server', i)) {
      const prev = i === 0 ? '' : content[i - 1];
      const next = content[i + 6] ?? '';
      if (!/[A-Za-z0-9_]/.test(prev) && /[\s{]/.test(next)) {
        // Look ahead to find the opening brace of this server block.
        let j = i + 6;
        while (j < content.length && content[j] !== '{' && content[j] !== ';') {
          if (content[j] === '#') {
            while (j < content.length && content[j] !== '\n') j++;
          } else {
            j++;
          }
        }
        if (content[j] === '{') {
          activeServerOpen = j;
          depth = 1;
          i = j + 1;
          continue;
        }
      }
    }

    if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && activeServerOpen !== -1) {
        serverBlocks.push({
          openBrace: activeServerOpen,
          closeBrace: i,
          body: content.slice(activeServerOpen + 1, i),
        });
        activeServerOpen = -1;
      }
    }
    i++;
  }

  // Pick the last server block containing an uncommented `listen ... 443` directive.
  const sslBlock = [...serverBlocks]
    .reverse()
    .find(b => /(^|\n)[ \t]*listen[ \t]+[^\n;#]*\b443\b/.test(b.body));

  if (!sslBlock) {
    throw new Error('Could not find an HTTPS (listen 443) server block in Nginx config.');
  }

  const before = content.slice(0, sslBlock.closeBrace).replace(/[ \t]*$/, '');
  const sep = before.endsWith('\n') ? '' : '\n';
  return `${before}${sep}\n    ${incDirective}\n${content.slice(sslBlock.closeBrace)}`;
}

/** Remove `include <includeDir>/*.conf;` cleanly from an existing server block. */
export function removeLocationsInclude(content: string, includeDir: string): string {
  const incRe = new RegExp(`^[ \\t]*include[ \\t]+${escapeRegExp(includeDir)}/\\*\\.conf;[ \\t]*\\r?\\n?`, 'gm');
  return content.replace(incRe, '');
}

/** Build the per-project Nginx location snippet (webhook + optional Mini App). */
export function buildProjectSnippet(opts: {
  project: string;
  webhookPath: string;
  port: number;
  allowlistFile: string;
  miniappEnabled: boolean;
  miniappPath: string;
}): string {
  const lines = [
    `# === AUTO-GENERATED SNIPPET: ${opts.project} ===`,
    `location = ${opts.webhookPath} {`,
    `    include ${opts.allowlistFile};`,
    ``,
    `    proxy_pass http://127.0.0.1:${opts.port};`,
    `    proxy_http_version 1.1;`,
    `    proxy_set_header Host $host;`,
    `    proxy_set_header X-Real-IP $remote_addr;`,
    `    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`,
    `    proxy_set_header X-Forwarded-Proto $scheme;`,
    `    proxy_read_timeout 90s;`,
    `    gzip off;`,
    `}`,
  ];

  if (opts.miniappEnabled) {
    lines.push(
      ``,
      `# Telegram Mini App for ${opts.project} (public HTTPS, initData verified by Bun backend)`,
      `location = ${opts.miniappPath} {`,
      `    return 301 $scheme://$host${opts.miniappPath}/;`,
      `}`,
      ``,
      `location ^~ ${opts.miniappPath}/ {`,
      `    # Override restrictive parent headers so Telegram WebView can embed the Mini App.`,
      `    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;`,
      `    add_header X-Content-Type-Options "nosniff" always;`,
      `    add_header Referrer-Policy "strict-origin-when-cross-origin" always;`,
      `    add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' https://telegram.org; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https:; frame-ancestors https://web.telegram.org https://*.telegram.org;" always;`,
      ``,
      `    client_max_body_size 10m;`,
      `    proxy_pass http://127.0.0.1:${opts.port};`,
      `    proxy_http_version 1.1;`,
      `    proxy_set_header Upgrade $http_upgrade;`,
      `    proxy_set_header Connection "upgrade";`,
      `    proxy_set_header Host $host;`,
      `    proxy_set_header X-Real-IP $remote_addr;`,
      `    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`,
      `    proxy_set_header X-Forwarded-Proto $scheme;`,
      `    proxy_read_timeout 90s;`,
      `}`
    );
  }

  return `${lines.join('\n')}\n`;
}

/** Detect an existing Nginx site file matching `server_name <domain>;`. */
export function findExistingSiteFile(domain: string): string | null {
  if (!existsSync(NGINX_SITES_ENABLED)) return null;
  const serverNameRe = new RegExp(`^[ \\t]*server_name[ \\t]+[^;]*\\b${escapeRegExp(domain)}\\b[^;]*;`, 'm');

  for (const entry of readdirSync(NGINX_SITES_ENABLED)) {
    const full = join(NGINX_SITES_ENABLED, entry);
    try {
      const content = readFileSync(full, 'utf8');
      if (serverNameRe.test(content)) {
        return realpathSync(full);
      }
    } catch {
      // Ignore unreadable entries
    }
  }
  return null;
}

/** Guard against route collisions with other bots sharing the same domain. */
export function checkPathCollision(domain: string, routePath: string, excludeProject: string): string | null {
  const dir = locationsDirFor(domain);
  if (!existsSync(dir)) return null;

  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.conf') || file === `${excludeProject}.conf`) continue;
    const text = readFileSync(join(dir, file), 'utf8');
    const escaped = escapeRegExp(routePath);
    const re = new RegExp(`location[ \\t]+(?:=|\\^~)?[ \\t]*${escaped}/?[ \\t]*\\{`);
    if (re.test(text)) {
      return file;
    }
  }
  return null;
}

export interface ConfigureNginxOptions {
  domain: string;
  project: string;
  webhookPath: string;
  port: number;
  restrictTelegramIps: boolean;
  certbotEmail: string;
  miniappEnabled: boolean;
  miniappPath: string;
}

export async function configureNginxSite(opts: ConfigureNginxOptions): Promise<void> {
  const includeDir = locationsDirFor(opts.domain);
  const allowlistFile = allowlistPathFor(opts.project);
  const snippetFile = join(includeDir, `${opts.project}.conf`);

  mkdirSync(NGINX_SNIPPETS, { recursive: true });
  mkdirSync(includeDir, { recursive: true });

  // Collision checks before touching Nginx
  const whConflict = checkPathCollision(opts.domain, opts.webhookPath, opts.project);
  if (whConflict) {
    throw new Error(`Webhook path '${opts.webhookPath}' collides with existing snippet ${whConflict}.`);
  }
  if (opts.miniappEnabled) {
    const maConflict = checkPathCollision(opts.domain, opts.miniappPath, opts.project);
    if (maConflict) {
      throw new Error(`Mini App path '${opts.miniappPath}' collides with existing snippet ${maConflict}.`);
    }
  }

  // Write allowlist snippet
  const allowlistContent = opts.restrictTelegramIps
    ? [
        '# Telegram published webhook IP ranges (https://core.telegram.org/bots/webhooks)',
        'allow 149.154.160.0/20;',
        'allow 91.108.4.0/22;',
        'deny all;',
        '',
      ].join('\n')
    : '# no IP restrictions\n';
  writeFileSync(allowlistFile, allowlistContent, { mode: 0o640 });

  const snippetContent = buildProjectSnippet({
    project: opts.project,
    webhookPath: opts.webhookPath,
    port: opts.port,
    allowlistFile,
    miniappEnabled: opts.miniappEnabled,
    miniappPath: opts.miniappPath,
  });

  const existingFile = findExistingSiteFile(opts.domain);
  if (existingFile) {
    msg(`Found existing Nginx site for ${opts.domain}: ${existingFile}`);
    const original = readFileSync(existingFile, 'utf8');
    const updated = insertLocationsInclude(original, includeDir);
    if (updated !== original) {
      writeFileSync(existingFile, updated);
    }
    writeFileSync(snippetFile, snippetContent, { mode: 0o644 });

    const test = await run(['nginx', '-t']);
    if (test.exitCode !== 0) {
      // Roll back cleanly
      rmSync(snippetFile, { force: true });
      if (updated !== original) writeFileSync(existingFile, original);
      throw new Error(`nginx -t failed (changes rolled back): ${test.stderr || test.stdout}`);
    }
    await runChecked(['systemctl', 'reload', 'nginx']);
    msg(`Updated Nginx site and reloaded (${snippetFile})`);
    return;
  }

  // First-time domain provisioning with Certbot
  const siteConf = join(NGINX_SITES_AVAILABLE, `${opts.domain}.conf`);
  const enabledLink = join(NGINX_SITES_ENABLED, `${opts.domain}.conf`);
  rmSync(siteConf, { force: true });
  rmSync(enabledLink, { force: true });

  msg(`Writing bootstrap HTTP config for ${opts.domain}`);
  writeFileSync(
    siteConf,
    `# === AUTO-GENERATED: ${opts.domain} (bootstrap) ===
server {
    listen 80;
    server_name ${opts.domain};

    location /.well-known/acme-challenge/ {
        root /var/www/html;
    }
    location / {
        return 200 "Ready for SSL";
        add_header Content-Type text/plain;
    }
}
`
  );
  symlinkSync(siteConf, enabledLink);
  await runChecked(['nginx', '-t']);
  await runChecked(['systemctl', 'reload', 'nginx']);

  msg(`Requesting Let's Encrypt certificate for ${opts.domain}`);
  await runChecked(
    [
      'certbot',
      '--nginx',
      '-d',
      opts.domain,
      '--non-interactive',
      '--agree-tos',
      '--email',
      opts.certbotEmail,
      '--redirect',
      '--hsts',
    ],
    { inherit: true }
  );

  msg(`Writing final HTTPS Nginx config for ${opts.domain}`);
  writeFileSync(
    siteConf,
    `# === AUTO-GENERATED: ${opts.domain} (TLS) ===
server {
    listen 80;
    server_name ${opts.domain};
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name ${opts.domain};

    ssl_certificate     /etc/letsencrypt/live/${opts.domain}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${opts.domain}/privkey.pem;
    include             /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam         /etc/letsencrypt/ssl-dhparams.pem;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy no-referrer always;

    client_max_body_size 1m;
    proxy_buffering off;

    # --- BOT LOCATIONS ---
    include ${includeDir}/*.conf;

    location = /health {
        add_header Cache-Control "no-store";
        return 200 "OK";
    }

    location / { return 404; }
}
`,
    { mode: 0o640 }
  );

  writeFileSync(snippetFile, snippetContent, { mode: 0o644 });
  await runChecked(['nginx', '-t']);
  await runChecked(['systemctl', 'reload', 'nginx']);

  if (!existsSync(RENEWAL_HOOK_PATH)) {
    mkdirSync('/etc/letsencrypt/renewal-hooks/post', { recursive: true });
    writeFileSync(
      RENEWAL_HOOK_PATH,
      '#!/usr/bin/env bash\n# Reload nginx after certbot renews TLS certificates\nsystemctl reload nginx\n',
      { mode: 0o755 }
    );
    chmodSync(RENEWAL_HOOK_PATH, 0o755);
    msg(`Wrote certbot renewal hook: ${RENEWAL_HOOK_PATH}`);
  }
  msg(`Nginx configured at ${siteConf}`);
}

export async function cleanupNginxForProject(opts: {
  project: string;
  domain: string;
  removeDomainFlag?: boolean;
  nonInteractive?: boolean;
  prompter?: Prompter;
}): Promise<void> {
  let domain = opts.domain.replace(/^https:\/\//, '').replace(/\/+$/, '');

  // Fallback discovery if .env was already deleted
  if (!domain && existsSync('/etc/nginx')) {
    for (const entry of readdirSync('/etc/nginx')) {
      if (!entry.startsWith('locations-')) continue;
      if (existsSync(join('/etc/nginx', entry, `${opts.project}.conf`))) {
        domain = entry.slice('locations-'.length);
        break;
      }
    }
  }

  if (!domain) {
    warn('No webhook domain found — skipping Nginx cleanup (likely polling mode).');
    return;
  }

  const includeDir = locationsDirFor(domain);
  const snippetFile = join(includeDir, `${opts.project}.conf`);
  const allowlistFile = allowlistPathFor(opts.project);

  if (existsSync(snippetFile)) {
    rmSync(snippetFile, { force: true });
    msg(`Removed Nginx snippet: ${snippetFile}`);
  }
  if (existsSync(allowlistFile)) {
    rmSync(allowlistFile, { force: true });
    msg(`Removed allowlist snippet: ${allowlistFile}`);
  }

  const remaining = existsSync(includeDir)
    ? readdirSync(includeDir).filter(f => f.endsWith('.conf'))
    : [];

  if (remaining.length === 0) {
    const existingSite = findExistingSiteFile(domain);
    const isAutoGenerated =
      existingSite !== null &&
      readFileSync(existingSite, 'utf8').includes(`# === AUTO-GENERATED: ${domain}`);

    if (isAutoGenerated && existingSite) {
      let removeSite = opts.removeDomainFlag ?? false;
      if (!opts.nonInteractive && opts.prompter && opts.removeDomainFlag === undefined) {
        warn(`No other bot projects remain on auto-generated domain '${domain}'.`);
        removeSite = await opts.prompter.askYesNo(
          `Remove the entire Nginx server block for ${domain}? (TLS cert stays intact)`,
          false
        );
      }

      if (removeSite) {
        rmSync(join(NGINX_SITES_ENABLED, `${domain}.conf`), { force: true });
        rmSync(existingSite, { force: true });
        rmSync(includeDir, { recursive: true, force: true });
        msg(`Removed Nginx site config and include dir for ${domain}`);
        warn(`Let's Encrypt cert was NOT removed (run 'certbot delete --cert-name ${domain}' manually if unused).`);
      } else {
        rmSync(includeDir, { recursive: true, force: true });
        const cleaned = removeLocationsInclude(readFileSync(existingSite, 'utf8'), includeDir);
        writeFileSync(existingSite, cleaned);
        msg(`Kept ${domain} server block; removed empty include directive.`);
      }
    } else if (existingSite) {
      // Pre-existing shared site: never delete it — cleanly detach only our include line.
      const original = readFileSync(existingSite, 'utf8');
      const cleaned = removeLocationsInclude(original, includeDir);
      if (cleaned !== original) {
        writeFileSync(existingSite, cleaned);
        msg(`Detached ${includeDir} include from existing site ${existingSite}`);
      }
      rmSync(includeDir, { recursive: true, force: true });
    } else {
      rmSync(includeDir, { recursive: true, force: true });
    }
  } else {
    msg(`${remaining.length} other project(s) still share ${domain} — leaving site block intact.`);
  }

  if (have('nginx')) {
    const test = await run(['nginx', '-t']);
    if (test.exitCode === 0) {
      await run(['systemctl', 'reload', 'nginx']);
    } else {
      warn(`nginx -t failed after cleanup: ${test.stderr || test.stdout}`);
    }
  }
}
