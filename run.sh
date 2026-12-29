#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Priya's Boutique — run the full stack locally.
#
#   ./run.sh              start backend (:8000) + frontend (:5173)
#   ./run.sh --reseed     wipe and re-seed the SQLite catalog first
#   ./run.sh --stop       stop both servers
#   ./run.sh --status     health-check both servers
#
# Backend deps are vendored into backend/.deps because this sandbox cannot
# create a venv (no ensurepip). On a normal machine use the standard path:
#
#   cd backend && python -m venv .venv && source .venv/bin/activate
#   pip install -r requirements.txt && python seed.py
#   uvicorn app.main:app --reload          # http://localhost:8000/docs
#
#   cd .. && npm install && npm run dev    # http://localhost:5173
# ---------------------------------------------------------------------------
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND_PORT=5173
BACKEND_PORT=8000
LOGS="$ROOT/.logs"
mkdir -p "$LOGS"

# shellcheck disable=SC1091
py() { PYTHONPATH="$BACKEND/.deps" python3 "$@"; }

stop_all() {
  pkill -f "uvicorn app.main" 2>/dev/null && echo "stopped uvicorn" || echo "uvicorn was not running"
  pkill -f "vite.*--port $FRONTEND_PORT" 2>/dev/null && echo "stopped vite" || echo "vite was not running"
  sleep 1
}

status() {
  for target in "backend http://127.0.0.1:$BACKEND_PORT/health" "frontend http://127.0.0.1:$FRONTEND_PORT/"; do
    name="${target%% *}"
    url="${target#* }"
    code=$(curl -fsS -m 5 -o /dev/null -w '%{http_code}' "$url" 2>/dev/null || echo 000)
    if [ "$code" = "200" ]; then echo "  $name  UP    $url"
    else echo "  $name  DOWN  $url (http $code)"; fi
  done
}

ensure_deps() {
  if [ ! -d "$BACKEND/.deps" ]; then
    echo "installing backend deps -> backend/.deps"
    python3 -m pip install --break-system-packages -q --target="$BACKEND/.deps" \
      -r "$BACKEND/requirements.txt" pytest httpx || exit 1
  fi
  [ -d "$ROOT/node_modules" ] || { echo "node_modules missing — run: npm install"; exit 1; }
}

seed() {
  [ -f "$BACKEND/.env" ] || cp "$BACKEND/.env.example" "$BACKEND/.env"
  if [ "${1:-}" = "--force" ]; then rm -f "$BACKEND"/priyas_boutique.db; fi
  if [ ! -f "$BACKEND/priyas_boutique.db" ]; then
    (cd "$BACKEND" && py seed.py) || exit 1
  else
    echo "db already seeded ($(du -h "$BACKEND/priyas_boutique.db" | cut -f1))"
  fi
}

start_backend() {
  # Fully detach: setsid + nohup + all three std fds redirected, then disown,
  # so the launcher never holds the caller's pipe open.
  (cd "$BACKEND" && setsid nohup env PYTHONPATH="$BACKEND/.deps" \
    python3 -m uvicorn app.main:app --host 0.0.0.0 --port "$BACKEND_PORT" \
    --log-level error </dev/null >"$LOGS/uvicorn.log" 2>&1 &) </dev/null >/dev/null 2>&1
  disown 2>/dev/null || true
}

start_frontend() {
  (cd "$ROOT" && setsid nohup npx vite --host 0.0.0.0 --port "$FRONTEND_PORT" \
    --strictPort </dev/null >"$LOGS/vite.log" 2>&1 &) </dev/null >/dev/null 2>&1
  disown 2>/dev/null || true
}

wait_for() { # url label attempts
  local url="$1" label="$2" attempts="${3:-25}"
  for _ in $(seq 1 "$attempts"); do
    code=$(curl -fsS -m 4 -o /dev/null -w '%{http_code}' "$url" 2>/dev/null || echo 000)
    [ "$code" = "200" ] && { echo "  $label ready"; return 0; }
    sleep 1
  done
  echo "  $label FAILED to come up"; return 1
}

case "${1:-}" in
  --stop)  stop_all; exit 0 ;;
  --status) status; exit 0 ;;
esac

[ "${1:-}" = "--reseed" ] && { stop_all; seed --force; } || ensure_deps
[ "${1:-}" != "--reseed" ] && { stop_all; ensure_deps; seed; }

echo "starting Priya's Boutique…"
start_backend
start_frontend

wait_for "http://127.0.0.1:$BACKEND_PORT/health" "backend  http://localhost:$BACKEND_PORT/docs"
wait_for "http://127.0.0.1:$FRONTEND_PORT/"      "frontend http://localhost:$FRONTEND_PORT"

echo
echo "  storefront   http://localhost:5173"
echo "  swagger      http://localhost:8000/docs"
echo "  tracking     http://localhost:5173/#/track/<ORDER_ID>"
echo "  owner verify http://localhost:5173/#/verify/<ORDER_ID>?token=<TOKEN>"
echo "  admin        http://localhost:5173/#/admin   (password: admin)"
echo
echo "  logs: .logs/uvicorn.log  .logs/vite.log"
echo "  stop: ./run.sh --stop    status: ./run.sh --status"
