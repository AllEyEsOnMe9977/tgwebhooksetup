// cli/setup.ts — Interactive & non-interactive Bun 1.5 Telegram Bot + Mini App installer.

import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { listManagedBots, printFleetTable } from './list';
import { getBoolFlag, getStringFlag, hasFlag, parseArgs } from './lib/args';
import { provisionMariaDb } from './lib/db';
import { configureNginxSite } from './lib/nginx';
import { scaffoldProject } from './lib/scaffold';
import {
  ensureAptPackages,
  genUuid,
  getDefaultHostname,
  isPortFree,
  pickFreePort,
  randSuffix,
  resolveBunBinary,
  verifyBotToken,
  waitForServiceHealth,
} from './lib/sys';
import { installAndStartService } from './lib/systemd';
import {
  die,
  isValidDomain,
  isValidOwnerIds,
  isValidProjectName,
  isValidRoutePath,
  isValidToken,
  msg,
  normalizeRoutePath,
  Prompter,
  step,
  warn,
} from './lib/ui';

function printHelp(): void {
  console.log(`tgwebhooksetup — Bun 1.5 + TypeScript Telegram Bot & Mini App Installer

Usage:
  sudo bash bun-webhook-setup.sh [options]

Options:
  --non-interactive, -y     Skip prompts (use flags & safe defaults)
  --token <bot_token>       Telegram bot token from @BotFather
  --mode <webhook|polling>  Update delivery mode (default: webhook)
  --project <name>          Project / systemd unit / user name (default: telegram-bot)
  --domain <https://host>   Public HTTPS domain (webhook mode)
  --port <num>              Local backend port (default: auto-pick free port)
  --webhook-path </path>    Webhook route path (default: /<project>_<random6>)
  --opt                     Install under /opt/<project>
  --local                   Install under ./<project>
  --dir <path>              Install under explicit directory path
  --secret <token>          Webhook secret token (default: auto UUID)
  --tg-ips <y|n>            Restrict webhook to Telegram IP ranges (default: n)
  --owners <id,id>          Comma-separated owner chat IDs (optional)
  --email <addr>            Let's Encrypt email (default: admin@<domain>)
  --miniapp / --no-miniapp  Enable/disable Telegram Mini App (webhook mode)
  --miniapp-path </path>    Mini App URL path (default: /<project>-app)
  --miniapp-title <text>    Mini App display title & menu button label
  --menu-button             Set Telegram chat menu button to launch Mini App (default: on)
  --no-menu-button          Skip setting Telegram chat menu button automatically
  --db <none|sqlite|mariadb> Database backend (default: none)
  --db-name <name>          MariaDB database name
  --db-user <name>          MariaDB username
  --list                    List all tgwebhooksetup-managed bots & exit
  --force                   Allow overwriting an existing project directory
  --skip-token-verify       Skip live Telegram getMe token check
  --upgrade-bun             Upgrade Bun to the latest release before setup
  --help, -h                Show this help text
`);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (hasFlag(args, 'help')) {
    printHelp();
    return;
  }

  if (hasFlag(args, 'list')) {
    printFleetTable(await listManagedBots());
    return;
  }

  if (typeof process.getuid === 'function' && process.getuid() !== 0) {
    die('Run as root (use sudo).');
  }

  const nonInteractive = hasFlag(args, 'non-interactive');
  const forceOverwrite = hasFlag(args, 'force');
  const skipTokenVerify = hasFlag(args, 'skip-token-verify');
  const prompter = new Prompter();
  const repoRoot = resolve(import.meta.dir, '..');
  const bunBin = resolveBunBinary();

  try {
    console.log(`\nTelegram Bot & Mini App Setup — Bun ${Bun.version} (${bunBin})`);

    // 1. Collect & validate bot token live
    let botToken = getStringFlag(args, 'token') ?? '';
    if (!botToken && !nonInteractive) {
      botToken = await prompter.ask('Telegram bot token');
    }
    if (!isValidToken(botToken)) die('Invalid or missing Telegram bot token.');

    let defaultProject = 'telegram-bot';
    if (!skipTokenVerify) {
      const me = await verifyBotToken(botToken);
      msg(`Verified bot: @${me.username} (${me.first_name}, id ${me.id})`);
      const suggested = me.username.toLowerCase().replace(/[^a-z0-9._-]/g, '-');
      if (suggested) defaultProject = suggested;
    }

    const modeFlag = (getStringFlag(args, 'mode') ?? '').toLowerCase();
    let botMode: 'webhook' | 'polling' = 'webhook';
    if (modeFlag === 'polling' || modeFlag === 'p') {
      botMode = 'polling';
    } else if (!modeFlag && !nonInteractive) {
      const m = (await prompter.ask('Bot mode - (w)ebhook or (p)olling?', 'w')).toLowerCase();
      botMode = m === 'p' || m === 'polling' ? 'polling' : 'webhook';
    }

    let project = getStringFlag(args, 'project') ?? '';
    if (!project) {
      project = nonInteractive
        ? defaultProject
        : await prompter.ask('Project name', defaultProject);
    }
    if (!isValidProjectName(project)) {
      die('Project name must contain only letters, numbers, ., _, or -.');
    }

    // Project directory
    const dirFlag = getStringFlag(args, 'dir');
    let projectDir: string;
    if (dirFlag) {
      projectDir = resolve(dirFlag);
    } else if (hasFlag(args, 'opt')) {
      projectDir = join('/opt', project);
    } else if (hasFlag(args, 'local')) {
      projectDir = resolve(process.cwd(), project);
    } else if (nonInteractive) {
      projectDir = join('/opt', project);
    } else {
      const useOpt = await prompter.askYesNo(`Place project under /opt/${project}?`, true);
      projectDir = useOpt ? join('/opt', project) : resolve(process.cwd(), project);
    }

    if (existsSync(join(projectDir, '.env')) && !forceOverwrite) {
      die(
        `Project '${project}' already exists at ${projectDir} (.env found). Pass --force to overwrite or choose another --project.`
      );
    }

    // Webhook & Mini App options
    let webhookDomain = '';
    let domainClean = '';
    let port: number | null = null;
    let webhookPath = '';
    let secretToken = '';
    let restrictTelegramIps = false;
    let certbotEmail = '';
    let miniappEnabled = false;
    let miniappPath = `/${project}-app`;
    let miniappTitle = `${project} App`;
    let miniappSetMenuButton = true;

    if (botMode === 'webhook') {
      const defaultDomain = `https://${await getDefaultHostname()}`;
      webhookDomain = getStringFlag(args, 'domain') ?? '';
      if (!webhookDomain) {
        if (nonInteractive) {
          die('--domain https://... is required in non-interactive webhook mode.');
        }
        webhookDomain = await prompter.ask('Public HTTPS domain', defaultDomain);
      }
      webhookDomain = webhookDomain.replace(/\/+$/, '').toLowerCase();
      if (!isValidDomain(webhookDomain)) {
        die('Domain must start with https:// and contain only a hostname.');
      }
      domainClean = webhookDomain.slice('https://'.length);

      const portFlag = getStringFlag(args, 'port');
      if (portFlag) {
        port = Number.parseInt(portFlag, 10);
        if (!Number.isInteger(port) || port <= 0 || port > 65535) die('Invalid port.');
        if (!isPortFree(port)) die(`Port ${port} is already in use.`);
      } else if (nonInteractive) {
        port = pickFreePort();
        msg(`Auto-picked free port: ${port}`);
      } else {
        const rawPort = await prompter.ask('Backend port (Enter to auto-pick free port)');
        if (!rawPort) {
          port = pickFreePort();
          msg(`Auto-picked free port: ${port}`);
        } else {
          port = Number.parseInt(rawPort, 10);
          if (!Number.isInteger(port) || port <= 0 || port > 65535) die('Invalid port.');
          if (!isPortFree(port)) die(`Port ${port} is already in use.`);
        }
      }

      const defaultWhPath = `/${project}_${randSuffix(6)}`;
      const whFlag = getStringFlag(args, 'webhook-path');
      if (whFlag) {
        webhookPath = normalizeRoutePath(whFlag, defaultWhPath);
      } else if (nonInteractive) {
        webhookPath = defaultWhPath;
      } else {
        const raw = await prompter.ask('Webhook path (Enter for random secure path)');
        webhookPath = raw ? normalizeRoutePath(raw, defaultWhPath) : defaultWhPath;
      }
      if (!isValidRoutePath(webhookPath)) die(`Invalid webhook path: ${webhookPath}`);

      secretToken = getStringFlag(args, 'secret') ?? '';
      if (!secretToken && !nonInteractive) {
        secretToken = await prompter.ask('Webhook secret token (Enter to auto-generate)');
      }
      if (!secretToken) {
        secretToken = genUuid();
        msg(`Generated webhook secret token.`);
      }

      const tgIpFlag = getBoolFlag(args, 'tg-ips');
      if (tgIpFlag !== undefined) {
        restrictTelegramIps = tgIpFlag;
      } else if (!nonInteractive) {
        restrictTelegramIps = await prompter.askYesNo('Restrict webhook to Telegram IP ranges?', false);
      }

      certbotEmail = getStringFlag(args, 'email') ?? '';
      if (!certbotEmail) {
        certbotEmail = nonInteractive
          ? `admin@${domainClean}`
          : await prompter.ask("Email for Let's Encrypt", `admin@${domainClean}`);
      }

      // Telegram Mini App options
      const maFlag = getBoolFlag(args, 'miniapp', 'no-miniapp');
      if (maFlag !== undefined) {
        miniappEnabled = maFlag;
      } else if (!nonInteractive) {
        miniappEnabled = await prompter.askYesNo('Enable Telegram Mini App (WebApp + initData API)?', true);
      }

      if (miniappEnabled) {
        const defaultMaPath = `/${project}-app`;
        const maPathFlag = getStringFlag(args, 'miniapp-path');
        miniappPath = maPathFlag
          ? normalizeRoutePath(maPathFlag, defaultMaPath)
          : nonInteractive
            ? defaultMaPath
            : normalizeRoutePath(await prompter.ask('Mini App URL path', defaultMaPath), defaultMaPath);

        if (!isValidRoutePath(miniappPath) || miniappPath === webhookPath) {
          die(`Invalid or conflicting Mini App path: ${miniappPath}`);
        }

        const maTitleFlag = getStringFlag(args, 'miniapp-title');
        miniappTitle = maTitleFlag
          ? maTitleFlag.trim()
          : nonInteractive
            ? `${project} App`
            : await prompter.ask('Mini App title / menu button label', `${project} App`);

        const menuFlag = getBoolFlag(args, 'menu-button', 'no-menu-button');
        miniappSetMenuButton =
          menuFlag !== undefined
            ? menuFlag
            : nonInteractive
              ? true
              : await prompter.askYesNo('Auto-configure Telegram chat menu button to open Mini App?', true);
      }
    }

    // Owner chat IDs (optional — empty allowed cleanly)
    let ownerChatIds = getStringFlag(args, 'owners') ?? '';
    if (ownerChatIds === '' && !nonInteractive) {
      ownerChatIds = await prompter.ask('Owner chat IDs (comma-separated, optional)');
    }
    ownerChatIds = ownerChatIds.replace(/\s+/g, '');
    if (!isValidOwnerIds(ownerChatIds)) {
      die('Owner chat IDs must be comma-separated integers (negatives allowed).');
    }

    // Database selection
    let dbType: 'none' | 'sqlite' | 'mariadb' = 'none';
    const dbFlag = (getStringFlag(args, 'db') ?? '').toLowerCase();
    if (dbFlag === 'sqlite' || dbFlag === 'mariadb' || dbFlag === 'none') {
      dbType = dbFlag;
    } else if (!dbFlag && !nonInteractive) {
      console.log('Database options:');
      console.log('  1) none (default)');
      console.log('  2) sqlite   (bun:sqlite — built into Bun, zero deps)');
      console.log('  3) mariadb  (Bun.SQL — built into Bun, zero deps)');
      const choice = await prompter.ask('Choose database', '1');
      dbType = choice === '2' ? 'sqlite' : choice === '3' ? 'mariadb' : 'none';
    }

    let dbName = '';
    let dbUser = '';
    let dbPass = '';
    if (dbType === 'mariadb') {
      const safeName = project.replace(/[^A-Za-z0-9_]/g, '_');
      dbName = getStringFlag(args, 'db-name') ?? '';
      dbUser = getStringFlag(args, 'db-user') ?? '';
      if (!dbName) {
        dbName = nonInteractive
          ? safeName
          : await prompter.ask('MariaDB database name', safeName);
      }
      if (!dbUser) {
        dbUser = nonInteractive
          ? `${safeName}_user`
          : await prompter.ask('MariaDB username', `${safeName}_user`);
      }
      dbPass = genUuid().replaceAll('-', '');
    }

    prompter.close();

    // 2. Execute provisioning steps
    const totalSteps = botMode === 'webhook' ? 4 : 3;
    let curStep = 1;

    step(curStep++, totalSteps, 'Installing system dependencies & database');
    if (botMode === 'webhook') {
      await ensureAptPackages(['nginx', 'certbot', 'python3-certbot-nginx', 'openssl']);
      await Bun.$`systemctl enable --now nginx`.quiet();
    } else {
      await ensureAptPackages(['openssl']);
    }
    if (dbType === 'mariadb') {
      await provisionMariaDb({ dbName, dbUser, dbPass });
    }

    if (botMode === 'webhook') {
      step(curStep++, totalSteps, `Configuring Nginx & TLS for ${domainClean}`);
      await configureNginxSite({
        domain: domainClean,
        project,
        webhookPath,
        port: port!,
        restrictTelegramIps,
        certbotEmail,
        miniappEnabled,
        miniappPath,
      });
    }

    step(curStep++, totalSteps, 'Scaffolding Bun 1.5 project & Bot API 10.5 wrapper');
    await scaffoldProject({
      repoRoot,
      bunBin,
      project,
      projectDir,
      botMode,
      botToken,
      secretToken,
      ownerChatIds,
      webhookDomain,
      webhookPath,
      port,
      miniappEnabled,
      miniappPath,
      miniappTitle,
      miniappSetMenuButton,
      dbType,
      dbName,
      dbUser,
      dbPass,
    });

    step(curStep++, totalSteps, 'Installing & starting hardened systemd service');
    const started = await installAndStartService({ project, projectDir, bunBin });
    const health = started
      ? await waitForServiceHealth({ project, port: botMode === 'webhook' ? port : null })
      : { ok: false, detail: 'systemctl enable --now failed' };

    // 3. Summary banner
    console.log('\n============================================================');
    msg(health.ok ? 'Setup complete — service healthy!' : 'Setup complete — check service health.');
    console.log(`  Project:   ${projectDir}`);
    console.log(`  Runtime:   Bun ${Bun.version} (${bunBin})`);
    console.log(`  Mode:      ${botMode}`);
    console.log(`  Health:    ${health.ok ? 'OK' : 'FAIL'} (${health.detail.split('\n')[0]})`);
    if (botMode === 'webhook') {
      console.log(`  Webhook:   ${webhookDomain}${webhookPath}`);
      if (miniappEnabled) {
        console.log(`  Mini App:  ${webhookDomain}${miniappPath}/`);
        console.log(`  MA API:    ${webhookDomain}${miniappPath}/api/health`);
      }
      console.log(`  Manage:    cd ${projectDir} && bun run webhook:status | webhook:info | webhook:me | webhook:menu`);
    }
    console.log(`  Docs:      ${join(projectDir, 'AGENTS.md')} | ${join(projectDir, 'docs', 'TG_API.md')}`);
    console.log(`  Database:  ${dbType}${dbType === 'mariadb' ? ` (${dbName})` : dbType === 'sqlite' ? ` (./data/${project}.sqlite3)` : ''}`);
    console.log(`  Fleet:     sudo bash ${join(repoRoot, 'bun-webhook-setup.sh')} --list`);
    console.log(`  Update TG: sudo ${projectDir}/scripts/update-tgapi.sh`);
    console.log(`  Uninstall: sudo bash ${join(repoRoot, 'bun-webhook-uninstall.sh')} ${project}`);
    console.log('============================================================\n');

    if (!health.ok) {
      warn(health.detail);
      process.exit(1);
    }
  } finally {
    prompter.close();
  }
}

await main().catch(err => {
  die(err instanceof Error ? err.message : String(err));
});
