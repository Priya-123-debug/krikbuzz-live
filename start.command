#!/bin/bash
# Starts Krikbuzz Live. Mac: double-click this file. Mac or Linux terminal: bash start.command
cd "$(dirname "$0")" || exit 1

stop() { echo; echo "$1"; [ -t 0 ] && read -r -p "Press Enter to close."; exit 1; }
open_browser() { [ -n "$NO_OPEN" ] || open "$URL" 2>/dev/null || xdg-open "$URL" >/dev/null 2>&1 || true; }
healthy() { curl -fs -m 2 "$URL/api/health" 2>/dev/null | grep -q lastBallMsAgo; }

# Same port the server will use: PORT from the terminal, then .env, then 3000.
[ -n "$PORT" ] || PORT=$(sed -n 's/^PORT=\([0-9][0-9]*\).*/\1/p' .env 2>/dev/null | tail -1)
export PORT="${PORT:-3000}"
URL="http://localhost:$PORT"

command -v node >/dev/null || stop "Node.js is missing. Install version 22 or newer from https://nodejs.org and try again."
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || stop "Node.js $(node -v) is too old. Install version 22 or newer from https://nodejs.org"

if healthy; then
  echo "Krikbuzz Live is already running at $URL"
  open_browser
  exit 0
fi

if [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  echo "Installing (first time only, needs internet)..."
  npm ci --no-audit --no-fund || stop "Install failed. Check your internet connection and try again."
  touch node_modules/.package-lock.json
fi

if [ ! -f client/dist/index.html ] || [ -n "$(find client package-lock.json -path client/dist -prune -o -type f -newer client/dist/index.html -print | head -1)" ]; then
  echo "Building the app..."
  npm run build || stop "Build failed. See the message above."
fi

# Open the browser as soon as the match is live.
( for _ in $(seq 60); do healthy && { echo "Open $URL  (press Ctrl + C here to stop)"; open_browser; break; }; sleep 0.5; done ) &
WAITER=$!
trap 'kill $WAITER 2>/dev/null' EXIT

node server/index.js
CODE=$?
[ $CODE -eq 0 ] || [ $CODE -eq 130 ] || stop "The app stopped with an error. If it says EADDRINUSE, another program is using port $PORT. Try: PORT=3001 bash start.command"
