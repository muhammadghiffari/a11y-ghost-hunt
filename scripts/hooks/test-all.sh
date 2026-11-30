#!/usr/bin/env bash
# Called by .kiro/hooks/test-after-task.json (PostTaskExec). Runs the full unit and property suite.
# Property tests run 100 times each here (FC_NUM_RUNS, unless it is already set) so the hook stays
# quick. CI and a plain `npm run test` leave FC_NUM_RUNS unset and run the spec counts.
# No-ops until the project is scaffolded and dependencies are installed.
cd "$(dirname "$0")/../.." || exit 0
[ -f package.json ] || exit 0
[ -d node_modules ] || { echo "test-all: node_modules missing, run npm install"; exit 0; }
export FC_NUM_RUNS="${FC_NUM_RUNS:-100}"
if npm run -s test >/dev/null 2>&1; then
  echo "test-all: tests OK (FC_NUM_RUNS=${FC_NUM_RUNS})"
else
  echo "test-all: tests FAILED (run: FC_NUM_RUNS=${FC_NUM_RUNS} npm run test)"
  exit 1
fi
