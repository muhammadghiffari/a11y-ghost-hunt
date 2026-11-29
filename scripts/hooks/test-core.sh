#!/usr/bin/env bash
# Called by .kiro/hooks/test-core-on-save.json. Ignores any arguments Kiro passes.
cd "$(dirname "$0")/../.." || exit 0
[ -f package.json ] || exit 0
[ -d node_modules ] || { echo "test-core: node_modules missing, run npm install"; exit 0; }
npx --no-install vitest run tests/core tests/lenses tests/exorcism --passWithNoTests --reporter=dot
