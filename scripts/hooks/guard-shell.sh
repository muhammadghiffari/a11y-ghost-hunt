#!/usr/bin/env bash
# Called by .kiro/hooks/guard-destructive-shell.json (PermissionRequest, matcher "shell").
# Reads the hook event JSON on stdin. Exit 2 = deny (per Kiro's PermissionRequest docs), exit 0 = no objection.
# The whole stdin payload is scanned as text, so this does not depend on the exact JSON shape.
# This is a seat belt for accidents, not a security boundary.
# TEST ONCE: PermissionRequest fires only when a call would prompt (auto-approved calls skip it). Ask the agent to run
# `git reset --hard` in a scratch repo and check it is blocked and logged. If it is not blocked, switch the hook's trigger
# to PreToolUse (same matcher "shell", same script; exit 2 blocks there too).
cd "$(dirname "$0")/../.." 2>/dev/null || true
payload="$(cat)"

deny() {
  echo "Blocked by guard-shell: $1" >&2
  mkdir -p .ghost-hunt 2>/dev/null
  printf '%s\t%s\n' "$(date -u +%FT%TZ)" "$1" >> .ghost-hunt/blocked-commands.log 2>/dev/null
  exit 2
}

has() { printf '%s' "$payload" | grep -Eq -- "$1"; }

# rm -rf is allowed for plain relative build folders (node_modules, dist, ...); blocked when it targets
# an absolute path, home, a parent folder, a glob or the current folder itself.
if has 'rm +(-[a-zA-Z]*[rR][a-zA-Z]*[fF]|-[a-zA-Z]*[fF][a-zA-Z]*[rR]|--recursive)'; then
  if has 'rm +-[a-zA-Z-]+[^|;&]*( /| ~|\$HOME| \.\.| \*| \.( |"|$))'; then
    deny "rm -rf with a risky target"
  fi
fi

has 'git +push[^"|;&]* (--force|-f)([ "]|$)' && deny "git push --force (use --force-with-lease only with the user's approval)"
has 'git +reset +--hard' && deny "git reset --hard"
has 'git +clean +-[a-zA-Z]*f' && deny "git clean -f"
has 'npm +publish' && deny "npm publish"
has 'curl[^|]*\|[ ]*(sudo +)?(ba|z)?sh' && deny "curl piped into a shell"
has 'wget[^|]*\|[ ]*(sudo +)?(ba|z)?sh' && deny "wget piped into a shell"
has 'chmod +-R +0?777' && deny "chmod -R 777"
has '(^|[^a-zA-Z])sudo( |")' && deny "sudo"

exit 0
