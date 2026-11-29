#!/usr/bin/env bash
# Called by .kiro/hooks/test-after-task.json (PostTaskExec). Runs the full unit and property suite.
# No-ops until the project is scaffolded and dependencies are installed.
cd "$(dirname "$0")/../.." || exit 0
[ -f package.json ] || exit 0
[ -d node_modules ] || { echo "test-all: node_modules missing, run npm install"; exit 0; }
if npm run -s test >/dev/null 2>&1; then
  echo "test-all: tests OK"
else
  echo "test-all: tests FAILED (run: npm run test)"
  exit 1
fi
