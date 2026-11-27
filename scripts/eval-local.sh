#!/usr/bin/env bash
# Simulates the evaluator end to end from a clean temporary directory:
# fresh clones -> venv -> pip install -> migrate -> seed_demo -> runserver
# -> npm install -> playwright install chromium -> npm start -> npm test.
#
# Usage (Linux/macOS, or Git Bash on Windows):
#   export EVAL_ADMIN_PASSWORD=... EVAL_AUDITOR_PASSWORD=... EVAL_TECHNICIAN_PASSWORD=...
#   scripts/eval-local.sh [API_REPO] [UI_REPO]
# Repos default to the public GitHub URLs; a local path also works (clones the committed HEAD).
set -euo pipefail

API_REPO=${1:-https://github.com/ShaanSolanki/wms-api.git}
UI_REPO=${2:-https://github.com/ShaanSolanki/wms-ui.git}
API_PORT=${API_PORT:-8011}
UI_PORT=${UI_PORT:-5181}
PYTHON=${PYTHON:-python3}
command -v "$PYTHON" >/dev/null || PYTHON=python

for var in EVAL_ADMIN_PASSWORD EVAL_AUDITOR_PASSWORD EVAL_TECHNICIAN_PASSWORD; do
  if [ -z "${!var:-}" ]; then echo "error: $var must be set (use disposable values)" >&2; exit 2; fi
done

WORK=$(mktemp -d)
echo "==> Workspace: $WORK"
API_PID=""; UI_PID=""
cleanup() {
  [ -n "$UI_PID" ] && kill "$UI_PID" 2>/dev/null || true
  [ -n "$API_PID" ] && kill "$API_PID" 2>/dev/null || true
}
trap cleanup EXIT

wait_for() { # url, name
  for _ in $(seq 1 90); do
    if curl -sf -o /dev/null "$1"; then echo "==> $2 is up"; return 0; fi
    sleep 1
  done
  echo "error: $2 did not start; see logs in $WORK" >&2
  exit 1
}

echo "==> Cloning"
git clone -q "$API_REPO" "$WORK/api"
git clone -q "$UI_REPO" "$WORK/ui"

echo "==> API setup"
cd "$WORK/api"
"$PYTHON" -m venv .venv
# shellcheck disable=SC1091
if [ -f .venv/bin/activate ]; then source .venv/bin/activate; else source .venv/Scripts/activate; fi
pip install -q -r requirements.txt
export SQLITE_PATH="$WORK/eval.sqlite3"
export DJANGO_ALLOWED_HOSTS="127.0.0.1,localhost"
export CORS_ALLOWED_ORIGINS="http://127.0.0.1:$UI_PORT"
python manage.py migrate --noinput
python manage.py seed_demo
python manage.py runserver "127.0.0.1:$API_PORT" --noreload >"$WORK/api.log" 2>&1 &
API_PID=$!
wait_for "http://127.0.0.1:$API_PORT/health/" "API"

echo "==> UI setup"
cd "$WORK/ui"
npm install --no-fund --no-audit
npx playwright install chromium
export API_BASE_URL="http://127.0.0.1:$API_PORT"
export VITE_API_BASE_URL="$API_BASE_URL" REACT_APP_API_BASE_URL="$API_BASE_URL"
export UI_BASE_URL="http://127.0.0.1:$UI_PORT" BASE_URL="http://127.0.0.1:$UI_PORT"
export PLAYWRIGHT_JSON_OUTPUT_FILE="$WORK/playwright-results.json"
HOST=127.0.0.1 PORT=$UI_PORT npm start >"$WORK/ui.log" 2>&1 &
UI_PID=$!
wait_for "$UI_BASE_URL" "UI"

echo "==> npm test"
status=0
npm test || status=$?
echo "==> Playwright exit code: $status"
echo "==> JSON report: $PLAYWRIGHT_JSON_OUTPUT_FILE ($(wc -c <"$PLAYWRIGHT_JSON_OUTPUT_FILE" 2>/dev/null || echo 0) bytes)"
exit "$status"
