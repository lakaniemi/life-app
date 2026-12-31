#!/usr/bin/env bash
# Claude Code hook: blocks the first push of every new HEAD, as a reminder to
# run the pre-push skill. Exit code 2 blocks the push and shows Claude the
# message.
set -euo pipefail

# The `if` filter in settings.json also lets through commands that Claude Code
# can't analyse, such as loops with variables.
command=$(jq -r '.tool_input.command')
if [[ "$command" != *"git push"* ]]; then
  exit 0
fi

# The hook runs before the whole command, so it can't see a commit made in it.
if [[ "$command" == *"git commit"* ]]; then
  echo "Run git commit and git push as separate commands." >&2
  exit 2
fi

branch=$(git branch --show-current)
unpushed=$(git rev-list --max-count=1 HEAD --not --remotes)
if [[ -z "$branch" || -z "$unpushed" ]]; then
  exit 0
fi

# Git removes this setting when the branch is deleted.
reminded="branch.$branch.prePushReminded"
head=$(git rev-parse HEAD)
if [[ "$(git config --local "$reminded")" == "$head" ]]; then
  exit 0
fi

git config --local "$reminded" "$head"
echo "Run the pre-push skill on the commits it hasn't checked yet, then push again." >&2
exit 2
