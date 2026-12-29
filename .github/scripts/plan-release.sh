#!/usr/bin/env bash
set -euo pipefail

version="$(jq -er '.info.productVersion' gostman-gui/wails.json)"
tag="v$version"
publish=true

published="$(gh release list --repo "$GITHUB_REPOSITORY" --limit 1000 --json tagName,isDraft --jq '.[] | select(.isDraft | not) | .tagName')"
if grep -qxF "$tag" <<< "$published"; then
  assets="$(gh release view "$tag" --repo "$GITHUB_REPOSITORY" --json assets --jq '.assets[].name')"
  if grep -qxF SHA256SUMS.sig <<< "$assets"; then
    publish=false
  else
    echo "$tag is published without SHA256SUMS.sig, so it is finished by this run."
  fi
fi

if [ "$publish" = true ]; then
  bash .github/scripts/changelog-notes.sh "$version" > /dev/null
  tagged="$(git ls-remote --tags origin "refs/tags/$tag" "refs/tags/$tag^{}" | awk 'END { print $1 }')"
  if [ -n "$tagged" ] && [ "$tagged" != "$GITHUB_SHA" ]; then
    echo "::error::The tag $tag exists on $tagged, not on $GITHUB_SHA, and has no finished release. Re-run the failed run of $tagged, or delete the tag and the release by hand, then push again."
    exit 1
  fi
fi

echo "version=$version" >> "$GITHUB_OUTPUT"
echo "publish=$publish" >> "$GITHUB_OUTPUT"
