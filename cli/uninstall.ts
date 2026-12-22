// cli/uninstall.ts — Symmetric teardown CLI for projects created by tgwebhooksetup.

import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getBoolFlag, getStringFlag, hasFlag, parseArgs } from './lib/args';
import { dropMariaDb } from './lib/db';
import { cleanupNginxForProject } from './lib/nginx';
import { parseEnvFile } from './lib/scaffold';
import { removeSystemUser } from './lib/sys';
import { removeService } from './lib/systemd';
import { die, isValidProjectName, msg, Prompter, warn } from './lib/ui';

function printHelp(): void {
  console.log(`tgwebhooksetup — Project Uninstaller (Bun + TypeScript)

Usage:
  sudo bash bun-webhook-uninstall.sh [project-name] [options]

Options:
  --dir <path>      Explicit project directory path
  --yes, -y         Skip confirmation prompt
  --remove-domain   Remove auto-generated Nginx site block if last project on domain
  --drop-db         Drop project MariaDB database & user
  --help, -h        Show this help text
`);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (hasFlag(args, 'help')) {
    printHelp();
    return;
  }
  if (typeof process.getuid === 'function' && process.getuid() !== 0) {
    die('Run as root (use sudo).');
  }

  const nonInteractive = hasFlag(args, 'yes') || hasFlag(args, 'non-interactive');
  const prompter = new Prompter();

  try {
    let project = args.positionals[0] ?? getStringFlag(args, 'project') ?? '';
    if (!project && !nonInteractive) {
      project = await prompter.ask('Project name to uninstall');
    }
    if (!project || !isValidProjectName(project)) {
      die('Valid project name is required.');
    }

    // Locate project directory
    const dirFlag = getStringFlag(args, 'dir');
    let projectDir = '';
    if (dirFlag && existsSync(dirFlag)) {
      projectDir = resolve(dirFlag);
    } else if (existsSync(join('/opt', project))) {
      projectDir = join('/opt', project);
    } else if (existsSync(resolve(process.cwd(), project))) {
      projectDir = resolve(process.cwd(), project);
    } else if (!nonInteractive) {
      const manual = await prompter.ask(
        'Project directory not found under /opt or ./ — enter full path (blank to skip)'
      );
      if (manual && existsSync(manual)) projectDir = resolve(manual);
    }

    if (projectDir) {
      msg(`Project directory: ${projectDir}`);
    } else {
      warn('No project directory found — will clean up systemd, Nginx, and system user if present.');
    }

    // Confirm
    if (!nonInteractive) {
      console.log('');
      warn('This will PERMANENTLY delete:');
      console.log(`  - systemd service: ${project}.service`);
      if (projectDir) console.log(`  - project directory: ${projectDir}`);
      console.log(`  - Nginx snippets for: ${project}`);
      console.log(`  - system user/group: ${project}`);
      console.log('');
      const confirm = await prompter.ask('Type the project name again to confirm deletion');
      if (confirm !== project) {
        die('Confirmation did not match. Aborted.');
      }
    }

    const env = projectDir ? parseEnvFile(join(projectDir, '.env')) : {};

    // 1. Stop & remove systemd service
    await removeService(project);

    // 2. Best-effort Telegram deleteWebhook
    if (env.TELEGRAM_BOT_TOKEN) {
      msg('Deleting Telegram webhook (best-effort)');
      try {
        await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/deleteWebhook`, {
          method: 'POST',
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        warn('Could not reach Telegram API to delete webhook (non-fatal).');
      }
    }

    // 3. Clean up Nginx snippets (and auto-generated site or shared include directive)
    await cleanupNginxForProject({
      project,
      domain: env.WEBHOOK_DOMAIN || '',
      removeDomainFlag: getBoolFlag(args, 'remove-domain'),
      nonInteractive,
      prompter,
    });

    // 4. Optional MariaDB cleanup
    if (env.DB_TYPE === 'mariadb' && env.DB_NAME && env.DB_USER) {
      const dropFlag = getBoolFlag(args, 'drop-db');
      let shouldDrop = dropFlag ?? false;
      if (!nonInteractive && dropFlag === undefined) {
        warn(`This project used MariaDB: database '${env.DB_NAME}', user '${env.DB_USER}'.`);
        shouldDrop = await prompter.askYesNo('Drop this MariaDB database and user?', false);
      }
      if (shouldDrop) {
        await dropMariaDb({ dbName: env.DB_NAME, dbUser: env.DB_USER });
      } else {
        msg(`Left MariaDB database '${env.DB_NAME}' and user '${env.DB_USER}' intact.`);
      }
    }

    // 5. Remove project directory
    if (projectDir && existsSync(projectDir)) {
      rmSync(projectDir, { recursive: true, force: true });
      msg(`Removed project directory: ${projectDir}`);
    }

    // 6. Remove dedicated system user & group
    await removeSystemUser(project);

    msg(`Uninstall complete for project: ${project}`);
  } finally {
    prompter.close();
  }
}

await main().catch(err => {
  die(err instanceof Error ? err.message : String(err));
});
