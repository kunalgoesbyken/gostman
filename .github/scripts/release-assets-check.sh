#!/usr/bin/env bash
set -euo pipefail

list=packaging/release-assets.txt
winget="$(ls -d packaging/winget/manifests/k/kunalgoesbyken/Gostman/*/ | sort -V | tail -n 1)"

names="$(grep -rhoE '((Gostman|gostman-cli)-[A-Za-z0-9._-]+\.(exe|zip|deb|dmg|tar\.gz|AppImage|zsync)|gostman-mcp\.mcpb)' \
  gostman-gui/internal/updates scripts packaging/README.md packaging/mcp "$winget" cmd/gostman/initci.go README.md gostman-gui/frontend/src/components/landing/downloads.js | sort -u)"

failed=0
for name in $names; do
  if ! grep -qxF "$name" "$list"; then
    echo "$name is named in the code or the scripts but is not in $list."
    failed=1
  fi
done
exit "$failed"
