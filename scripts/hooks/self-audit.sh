#!/usr/bin/env bash
# Called by .kiro/hooks/full-self-audit-on-ui-save.json (disabled by default).
cd "$(dirname "$0")/../.." || exit 0
[ -f package.json ] || exit 0
[ -d node_modules ] || { echo "self-audit: node_modules missing, run npm install"; exit 0; }
npm run -s build && npm run -s audit:self
