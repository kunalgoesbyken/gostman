#!/usr/bin/env bash
set -euo pipefail

version="${1:?usage: update-winget-manifest.sh <version> <SHA256SUMS file>}"
sums="${2:?}"
root="$(dirname "$0")/../packaging/winget/manifests/k/kunalgoesbyken/Gostman"

previous="$(ls "$root" | sort -V | tail -n 1)"
if [ "$previous" != "$version" ]; then
  cp -R "$root/$previous" "$root/$version"
fi

for file in "$root/$version"/*.yaml; do
  sed -E -i \
    -e "s/^(PackageVersion: ).*/\1$version/" \
    -e "s#(releases/(download|tag)/v)[0-9][^/]*#\1$version#" \
    "$file"
done

installer="$root/$version/kunalgoesbyken.Gostman.installer.yaml"
for asset in $(sed -nE 's#^ +InstallerUrl: .*/([^/]+)$#\1#p' "$installer"); do
  hash="$(awk -v asset="$asset" '$2 == asset { print toupper($1) }' "$sums")"
  if [ -z "$hash" ]; then
    echo "No checksum for $asset in $sums" >&2
    exit 1
  fi
  awk -v asset="$asset" -v hash="$hash" '
    index($0, "/" asset) { armed = 1 }
    armed && /InstallerSha256:/ { sub(/[0-9A-Fa-f]{64}/, hash); armed = 0 }
    { print }
  ' "$installer" > "$installer.new"
  mv "$installer.new" "$installer"
done

if [ "$previous" != "$version" ]; then
  rm -rf "${root:?}/$previous"
fi
echo "$root/$version"
