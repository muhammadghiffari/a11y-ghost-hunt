#!/usr/bin/env bash
# Called by .kiro/hooks/verify-on-stop.json. Runs every cheap gate and reports all failures, not just the first.
cd "$(dirname "$0")/../.." || exit 0
[ -f package.json ] || exit 0
[ -d node_modules ] || { echo "verify: node_modules missing, run npm install"; exit 0; }

status=0
run() {
  local name="$1"; shift
  if "$@" >/dev/null 2>&1; then
    echo "verify: $name OK"
  else
    echo "verify: $name FAILED (run: $*)"
    status=1
  fi
}

run lint npm run -s lint
run typecheck npm run -s typecheck
run tests npm run -s test
exit $status
