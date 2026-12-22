#!/usr/bin/env bash
###############################################################################
# bun-webhook-uninstall.sh — Thin bootstrapper for the Bun + TS uninstall CLI.
# Usage: sudo bash bun-webhook-uninstall.sh [project-name] [options]
###############################################################################
set -euo pipefail
IFS=$'\n\t'

COLOR_ERR="\e[31m"; COLOR_CLEAR="\e[0m"
die() { printf "%b[ERROR]%b %s\n" "$COLOR_ERR" "$COLOR_CLEAR" "$*"; exit 1; }

[[ $EUID -eq 0 ]] || die "Run as root (use sudo)."

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ -x /usr/local/bin/bun ]]; then
  BUN_BIN="/usr/local/bin/bun"
elif [[ -x /root/.bun/bin/bun ]]; then
  BUN_BIN="/root/.bun/bin/bun"
elif command -v bun >/dev/null 2>&1; then
  BUN_BIN="$(command -v bun)"
else
  die "Bun binary not found. Install Bun or run bun-webhook-setup.sh first."
fi

exec "$BUN_BIN" run "$SCRIPT_DIR/cli/uninstall.ts" "$@"
