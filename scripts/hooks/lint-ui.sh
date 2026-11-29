#!/usr/bin/env bash
# Called by .kiro/hooks/lint-ui-on-save.json. Ignores any arguments Kiro passes.
# No-ops until the project is scaffolded and dependencies are installed.
cd "$(dirname "$0")/../.." || exit 0
[ -f package.json ] || exit 0
[ -d node_modules ] || { echo "lint-ui: node_modules missing, run npm install"; exit 0; }
npx --no-install eslint src/ui --max-warnings 0
