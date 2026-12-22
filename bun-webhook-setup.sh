#!/usr/bin/env bash
###############################################################################
# bun-webhook-setup.sh — Thin bootstrapper for the Bun + TypeScript setup CLI.
# Ensures Bun (1.5+ latest) is installed and copied to /usr/local/bin/bun
# (so hardened systemd units with ProtectHome=true can execute it), then
# hands off immediately to `bun run cli/setup.ts`.
###############################################################################
set -euo pipefail
IFS=$'\n\t'

COLOR_OK="\e[32m"; COLOR_WARN="\e[33m"; COLOR_ERR="\e[31m"; COLOR_CLEAR="\e[0m"
msg()  { printf "%b[INFO ]%b %s\n"  "$COLOR_OK"   "$COLOR_CLEAR" "$*"; }
warn() { printf "%b[WARN ]%b %s\n"  "$COLOR_WARN" "$COLOR_CLEAR" "$*"; }
die()  { printf "%b[ERROR]%b %s\n"  "$COLOR_ERR"  "$COLOR_CLEAR" "$*"; exit 1; }

[[ $EUID -eq 0 ]] || die "Run as root (use sudo)."
command -v apt-get >/dev/null 2>&1 || die "This script targets Debian/Ubuntu (apt-get)."

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

UPGRADE_BUN=0
for arg in "$@"; do
  [[ "$arg" == "--upgrade-bun" ]] && UPGRADE_BUN=1
done

ensure_bootstrap_deps() {
  local missing=()
  for pkg in curl ca-certificates unzip; do
    command -v "$pkg" >/dev/null 2>&1 || missing+=("$pkg")
  done
  if ! command -v unzip >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1; then
    msg "Installing bootstrap tools (curl, ca-certificates, unzip)"
    apt-get update -qq
    apt-get install -y -qq curl ca-certificates unzip
  fi
}

install_or_upgrade_bun() {
  ensure_bootstrap_deps
  if [[ -x /root/.bun/bin/bun ]]; then
    if [[ "$UPGRADE_BUN" -eq 1 ]]; then
      msg "Upgrading Bun via 'bun upgrade'"
      /root/.bun/bin/bun upgrade || warn "bun upgrade failed; keeping current version."
    else
      local ver
      ver="$(/root/.bun/bin/bun --version 2>/dev/null || echo "0.0.0")"
      local major minor
      IFS='.' read -r major minor _ <<<"$ver"
      if [[ "${major:-0}" -lt 1 || ( "${major:-0}" -eq 1 && "${minor:-0}" -lt 5 ) ]]; then
        msg "Detected Bun $ver (< 1.5); upgrading to latest..."
        /root/.bun/bin/bun upgrade || warn "bun upgrade failed; continuing with Bun $ver."
      fi
    fi
  elif ! command -v bun >/dev/null 2>&1; then
    msg "Installing latest Bun via https://bun.sh/install"
    curl -fsSL https://bun.sh/install | bash \
      || die "Bun installation failed. Check network access to bun.sh / github.com."
  fi
}

install_or_upgrade_bun

# Always COPY (never symlink) /root/.bun/bin/bun -> /usr/local/bin/bun because
# systemd units run as an unprivileged user with ProtectHome=true.
if [[ -x /root/.bun/bin/bun ]]; then
  rm -f /usr/local/bin/bun
  cp -f /root/.bun/bin/bun /usr/local/bin/bun
  chmod 755 /usr/local/bin/bun
  BUN_BIN="/usr/local/bin/bun"
elif command -v bun >/dev/null 2>&1; then
  BUN_BIN="$(command -v bun)"
else
  die "Bun binary not found at /root/.bun/bin/bun or on PATH."
fi

msg "Using Bun $("$BUN_BIN" --version) at $BUN_BIN"
exec "$BUN_BIN" run "$SCRIPT_DIR/cli/setup.ts" "$@"
