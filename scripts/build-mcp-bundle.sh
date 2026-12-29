#!/usr/bin/env bash
set -euo pipefail

version="${1:?usage: build-mcp-bundle.sh <version> <folder with the gostman-cli archives>}"
files="$(cd "${2:?}" && pwd)"
root="$(cd "$(dirname "$0")/.." && pwd)"
staging="$(mktemp -d)"
trap 'rm -rf "$staging"' EXIT

bundle="$staging/bundle"
mkdir -p "$bundle/server"
for target in darwin-arm64 darwin-amd64 linux-amd64; do
  mkdir "$staging/$target"
  tar -xzf "$files/gostman-cli-$target.tar.gz" -C "$staging/$target"
done
lipo -create "$staging/darwin-arm64/gostman" "$staging/darwin-amd64/gostman" -output "$bundle/server/gostman-macos"
mv "$staging/linux-amd64/gostman" "$bundle/server/gostman"
unzip -q "$files/gostman-cli-windows-amd64.zip" gostman.exe -d "$bundle/server"
chmod 755 "$bundle/server"/*

cp "$root/gostman-gui/build/appicon.png" "$bundle/icon.png"
cp "$root/LICENSE" "$bundle/LICENSE"
jq --arg version "$version" --slurpfile listing "$root/packaging/mcp/server.json" \
  '. + { version: $version, display_name: $listing[0].title, description: $listing[0].description, homepage: $listing[0].websiteUrl, repository: { type: "git", url: $listing[0].repository.url } }' \
  "$root/packaging/mcp/manifest.json" > "$bundle/manifest.json"

archive="$files/gostman-mcp.mcpb"
rm -f "$archive"
(cd "$bundle" && zip -q -X -D -r "$archive" manifest.json icon.png LICENSE server)
echo "$archive"
