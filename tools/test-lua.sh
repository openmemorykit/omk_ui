#!/bin/sh
# Lua checks of omk_ui, run on the host after npm run check (which installed the shared fixtures).
set -eu

IMAGE=omk_ui-lua-test
WORKTREE=$(cd "$(dirname "$0")/.." && pwd)
MAIN_REPOSITORY=$(dirname "$(git -C "$WORKTREE" rev-parse --path-format=absolute --git-common-dir)")

# A git worktree points to the .git of its main repository: mount both at the same paths.
MAIN_MOUNT=""
if [ "$MAIN_REPOSITORY" != "$WORKTREE" ]; then
  MAIN_MOUNT="-v $MAIN_REPOSITORY:$MAIN_REPOSITORY:ro"
fi

docker build -q -t "$IMAGE" -f "$WORKTREE/tools/lua-test.Dockerfile" "$WORKTREE/tools" > /dev/null

# shellcheck disable=SC2086
run_in_image() {
  docker run --rm --user "$(id -u):$(id -g)" -v "$WORKTREE:$WORKTREE:ro" $MAIN_MOUNT -w "$WORKTREE" "$IMAGE" "$@"
}

run_in_image sh -c 'find omk_ui -name "*.lua" -not -path "omk_ui/dist/*" -not -path "omk_ui/web/*" | sort | xargs luac5.4 -p'
run_in_image busted --lpath='./?.lua' test/lua
