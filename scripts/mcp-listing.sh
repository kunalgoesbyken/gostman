#!/usr/bin/env bash
set -euo pipefail

version="${1:?usage: mcp-listing.sh <version> <SHA256SUMS file>}"
sums="${2:?}"
root="$(cd "$(dirname "$0")/.." && pwd)"
asset=gostman-mcp.mcpb

hash="$(awk -v asset="$asset" '$2 == asset { print $1 }' "$sums")"
if [ -z "$hash" ]; then
  echo "No checksum for $asset in $sums" >&2
  exit 1
fi

jq --arg version "$version" --arg asset "$asset" --arg hash "$hash" \
  '.version = $version | .packages[0] += { identifier: "\(.repository.url)/releases/download/v\($version)/\($asset)", fileSha256: $hash }' \
  "$root/packaging/mcp/server.json"
