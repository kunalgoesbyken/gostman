#!/usr/bin/env bash
set -euo pipefail

version="${1:?usage: changelog-notes.sh <version>}"

if ! awk -v heading="## [$version]" 'index($0, heading) == 1 { found = 1; next } found && /^## \[/ { exit } found { print } END { exit !found }' CHANGELOG.md; then
  echo "::error::CHANGELOG.md has no section '## [$version]', so version $version cannot be released. Add its section, then push again." >&2
  exit 1
fi
