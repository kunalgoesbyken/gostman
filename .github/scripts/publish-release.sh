#!/usr/bin/env bash
set -euo pipefail

id="${1:?usage: publish-release.sh <draft release id> <asset list file>}"
list="${2:?}"
repo="${GITHUB_REPOSITORY:?}"

expected="$(sort "$list")"
actual="$(gh api "repos/$repo/releases/$id" --jq '.assets[] | select(.state == "uploaded") | .name' | sort)"
if [ "$expected" != "$actual" ]; then
  echo "::error::The draft release does not hold exactly the files of $list, so it stays a draft."
  echo "Missing from the release:"
  comm -23 <(echo "$expected") <(echo "$actual")
  echo "In the release but not in the list:"
  comm -13 <(echo "$expected") <(echo "$actual")
  exit 1
fi

gh api --method PATCH "repos/$repo/releases/$id" -F draft=false -f make_latest=true > /dev/null
echo "Published release $id."
