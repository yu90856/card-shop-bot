#!/usr/bin/env bash
# setup.sh — install dependencies for card-shop-bot (Linux / macOS). Does NOT log in or start the bot.
set -euo pipefail
cd "$(dirname "$0")"
say(){ printf '%s\n' "$*"; }

# 1) Node.js >= 18
if ! command -v node >/dev/null 2>&1; then
  say "ERROR: Node.js not found. Install Node.js 18+ (https://nodejs.org or your package manager), then re-run."; exit 1
fi
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
if [ "$NODE_MAJOR" -lt 18 ]; then say "ERROR: Node.js 18+ required, found $(node -v)."; exit 1; fi
say "Node $(node -v) OK"

# 2) npm install
npm install --no-audit --no-fund

# 3) Browser: Google Chrome (or Chromium via CHROME_PATH)
CHROME=""
for c in "${CHROME_PATH:-}" /opt/google/chrome/chrome /usr/bin/google-chrome /usr/bin/google-chrome-stable \
         /usr/bin/chromium /usr/bin/chromium-browser /snap/bin/chromium \
         "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "$HOME/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"; do
  if [ -n "$c" ] && [ -x "$c" ]; then CHROME="$c"; break; fi
done
if [ -z "$CHROME" ]; then
  OS=$(uname -s)
  if [ "$OS" = "Linux" ] && command -v apt-get >/dev/null 2>&1; then
    say "Google Chrome not found; installing..."
    SUDO=""; [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1 && SUDO="sudo"
    TMP=$(mktemp -d)
    ARCH=$(dpkg --print-architecture 2>/dev/null || echo amd64)
    if [ "$ARCH" = "amd64" ] && curl -fsSL -o "$TMP/chrome.deb" https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb; then
      $SUDO apt-get update -y >/dev/null 2>&1 || true
      $SUDO apt-get install -y "$TMP/chrome.deb" || $SUDO apt-get install -y -f
    else
      $SUDO apt-get update -y >/dev/null 2>&1 || true
      $SUDO apt-get install -y chromium || $SUDO apt-get install -y chromium-browser || true
    fi
    rm -rf "$TMP"
  elif [ "$OS" = "Darwin" ] && command -v brew >/dev/null 2>&1; then
    say "Google Chrome not found; installing via Homebrew..."
    brew install --cask google-chrome || true
  fi
  for c in /opt/google/chrome/chrome /usr/bin/google-chrome /usr/bin/chromium /usr/bin/chromium-browser /snap/bin/chromium \
           "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"; do
    if [ -x "$c" ]; then CHROME="$c"; break; fi
  done
fi
if [ -z "$CHROME" ]; then
  say "WARNING: Chrome/Chromium not found. Install Google Chrome, or set CHROME_PATH=/path/to/chrome in .env."
else
  say "Browser: $CHROME"
  # Linux: shared libraries Chrome needs (best effort)
  if [ "$(uname -s)" = "Linux" ] && [ -x node_modules/.bin/playwright-core ]; then
    SUDO=""; [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1 && SUDO="sudo"
    $SUDO env "PATH=$PATH" npx --yes playwright install-deps chrome >/dev/null 2>&1 \
      || say "NOTE: could not auto-install Chrome system libraries (needs root). If Chrome fails to start, run: sudo npx playwright install-deps chrome"
  fi
fi

# 4) Profile directory
PROFILE_DIR_EFF="${PROFILE_DIR:-profiles}"
mkdir -p "$PROFILE_DIR_EFF"
say "Profile dir: $PROFILE_DIR_EFF"

# 5) .env template
[ -f .env ] || { cp .env.example .env; say "Created .env from .env.example (edit if needed)."; }

RAM_GB=$( (command -v free >/dev/null 2>&1 && free -g | awk '/^Mem:/{print $2}') || sysctl -n hw.memsize 2>/dev/null | awk '{printf "%d", $1/1073741824}' || echo "?")
say ""
say "Setup done. RAM: ${RAM_GB} GB (about 1 GB per parallel run)."
say "Next steps:"
say "  1) Log in once (the user signs in themselves in a visible browser):  npm run login"
say "  2) Test one run:   node bot.mjs --runs 1 --speed 60"
say "  3) Start farming:  npm start        (see AGENTS.md for --parallel sizing)"
