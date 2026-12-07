#!/usr/bin/env bash
# Build and run Wolly Store.
#
#   ./run.sh              build the frontend and backend, then start the game on http://localhost:8080
#   ./run.sh --no-build   start the jar that was built last time
#   ./run.sh dev          backend on :8080 plus the Vite dev server with hot reload on http://localhost:5173
#   ./run.sh test         run the frontend and backend tests
#   ./run.sh --adduser --username=NAME --password=PASSWORD [--administrator=true]
#                         create an account without an invite (works while the server runs)
#
# Environment:
#   WOLLY_DATA_DIR   where the H2 database is kept (default: ~/.wolly-store)
#   SERVER_PORT      port for the backend (default: 8080; dev mode expects 8080)

# started as `sh run.sh`: run again with bash, which this script needs
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND="$ROOT/frontend"
BACKEND="$ROOT/backend"
JAR="$BACKEND/target/wolly-store-0.1.0.jar"

say() { printf '\033[1;35m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31merror:\033[0m %s\n' "$*" >&2; exit 1; }

need() {
  command -v "$1" >/dev/null 2>&1 || die "$1 is not installed. $2"
}

check_java() {
  need java "Install Java 25 or newer."
  local v
  v="$(java -version 2>&1 | sed -n 's/.*version "\([0-9]*\).*/\1/p' | head -n1)"
  [[ -n "$v" && "$v" -ge 25 ]] || die "Java 25 or newer is needed (found: ${v:-unknown})."
}

check_node() {
  need node "Install Node.js 20.19+ or 22.12+."
  need npm "Install npm (it comes with Node.js)."
  local major minor
  IFS=. read -r major minor _ <<<"$(node -v | tr -d v)"
  if (( major < 20 || (major == 20 && minor < 19) || (major == 21) || (major == 22 && minor < 12) )); then
    die "Node.js 20.19+ or 22.12+ is needed (found: $(node -v))."
  fi
}

check_all() {
  check_java
  need mvn "Install Maven 3.9 or newer."
  check_node
}

npm_deps() {
  if [[ ! -d "$FRONTEND/node_modules" ]]; then
    say "Installing frontend packages"
    (cd "$FRONTEND" && npm ci)
  fi
}

build() {
  npm_deps
  say "Building the frontend"
  (cd "$FRONTEND" && npm run build)
  say "Building the backend jar"
  (cd "$BACKEND" && mvn -q -DskipTests package)
}

start() {
  [[ -f "$JAR" ]] || die "No jar yet at $JAR. Run ./run.sh without --no-build first."
  say "Starting Wolly Store on http://localhost:${SERVER_PORT:-8080} (data: ${WOLLY_DATA_DIR:-~/.wolly-store}). Stop with Ctrl+C."
  exec java -jar "$JAR"
}

dev() {
  npm_deps
  say "Starting the backend on :${SERVER_PORT:-8080}"
  (cd "$BACKEND" && mvn -q spring-boot:run) &
  local backend_pid=$!
  # stop the backend when the dev server stops (Ctrl+C or an error)
  trap 'kill "$backend_pid" 2>/dev/null || true; wait "$backend_pid" 2>/dev/null || true' EXIT INT TERM
  say "Starting the dev server: open http://localhost:5173"
  (cd "$FRONTEND" && npm run dev)
}

add_user() {
  if [[ ! -f "$JAR" ]]; then
    check_all
    build
  fi
  # same database as the server; no web server is started
  java -jar "$JAR" "$@"
}

run_tests() {
  npm_deps
  say "Frontend tests"
  (cd "$FRONTEND" && npm test)
  say "Backend tests"
  (cd "$BACKEND" && mvn -q test)
  say "All tests passed"
}

case "${1:-}" in
  "")          check_all; build; start ;;
  --no-build)  check_java; start ;;
  dev)         check_all; dev ;;
  test)        check_all; run_tests ;;
  --adduser)   check_java; add_user "$@" ;;
  -h|--help)   sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//' ;;
  *)           die "Unknown option '$1'. Try ./run.sh --help" ;;
esac
