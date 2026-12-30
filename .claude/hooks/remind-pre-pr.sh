#!/usr/bin/env bash
# Claude Code hook: blocks opening a branch's PR once, as a reminder to run the
# pre-pr skill. Exit code 2 blocks the command and shows Claude the message.
set -euo pipefail

# The `if` filter in settings.json also lets through commands that Claude Code
# can't analyse, such as loops with variables.
command=$(jq -r '.tool_input.command')
if [[ "$command" != *"gh pr create"* ]]; then
  exit 0
fi

branch=$(git branch --show-current)
if [[ -z "$branch" ]]; then
  exit 0
fi

# Git removes this setting when the branch is deleted.
reminded="branch.$branch.prePrReminded"
if git config --local "$reminded" > /dev/null; then
  exit 0
fi

git config --local "$reminded" true
echo "Run the pre-pr skill on this branch, then open the PR again." >&2
exit 2
