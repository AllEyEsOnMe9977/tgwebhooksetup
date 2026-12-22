// cli/lib/args.ts — Zero-dependency CLI flag parser for setup & uninstall.

export interface ParsedArgs {
  flags: Record<string, string | boolean>;
  positionals: string[];
}

export function parseArgs(argv: string[]): ParsedArgs {
  const flags: Record<string, string | boolean> = {};
  const positionals: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (arg === '-y') {
      flags.yes = true;
      flags['non-interactive'] = true;
      continue;
    }
    if (arg === '-h') {
      flags.help = true;
      continue;
    }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
        continue;
      }
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('-')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
      continue;
    }
    positionals.push(arg);
  }

  return { flags, positionals };
}

export function getStringFlag(args: ParsedArgs, key: string): string | undefined {
  const val = args.flags[key];
  return typeof val === 'string' ? val : undefined;
}

export function hasFlag(args: ParsedArgs, key: string): boolean {
  return args.flags[key] === true;
}

export function getBoolFlag(args: ParsedArgs, yesKey: string, noKey?: string): boolean | undefined {
  if (noKey && args.flags[noKey] === true) return false;
  const val = args.flags[yesKey];
  if (val === true) return true;
  if (val === false) return false;
  if (typeof val === 'string') {
    if (/^(1|true|yes|y|on)$/i.test(val)) return true;
    if (/^(0|false|no|n|off)$/i.test(val)) return false;
  }
  return undefined;
}
