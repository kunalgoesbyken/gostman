#!/usr/bin/env bash
set -euo pipefail

sha="${1:?usage: wait-for-ci.sh <commit sha>}"
repo="${GITHUB_REPOSITORY:?}"
interval="${CI_POLL_SECONDS:-30}"
appear_limit="${CI_APPEAR_SECONDS:-600}"
finish_limit="${CI_FINISH_SECONDS:-3300}"

list() {
  gh run list --repo "$repo" --workflow ci.yml --commit "$sha" --event push --json status,conclusion,url --jq "$1"
}

started="$SECONDS"
while true; do
  state="$(list 'if length == 0 then "none" elif any(.[]; .status != "completed") then "running" elif all(.[]; .conclusion == "success") then "passed" else "failed" end')"
  waited=$(( SECONDS - started ))

  case "$state" in
    passed)
      echo "CI passed for $sha."
      exit 0
      ;;
    failed)
      echo "::error::CI did not pass for $sha, so nothing is released: $(list '[.[].url] | join(" ")')"
      exit 1
      ;;
    none)
      if [ "$waited" -ge "$appear_limit" ]; then
        echo "::error::No CI run started for $sha within ${appear_limit}s, so nothing is released."
        exit 1
      fi
      echo "No CI run for $sha yet."
      ;;
    *)
      echo "CI is still running for $sha."
      ;;
  esac

  if [ "$waited" -ge "$finish_limit" ]; then
    echo "::error::CI did not finish for $sha within ${finish_limit}s, so nothing is released."
    exit 1
  fi
  sleep "$interval"
done
