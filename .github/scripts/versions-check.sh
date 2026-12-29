#!/usr/bin/env bash
set -euo pipefail

workflow_value() {
  sed -nE "s/^  $2: '([^']+)'\$/\1/p" ".github/workflows/$1"
}

failed=0
expect() {
  if [ "$2" != "$3" ]; then
    echo "$1 is $2 where $4 says $3."
    failed=1
  fi
}

go_image="$(sed -nE '1s/^FROM .*golang:([0-9.]+)-.*/\1/p' Dockerfile)"
node_image="$(sed -nE '1s/^FROM .*node:([0-9]+)-.*/\1/p' Dockerfile.web)"
expect "GO_VERSION in Dockerfile.web" "$(sed -nE 's/^FROM .*golang:([0-9.]+)-.*/\1/p' Dockerfile.web)" "$go_image" Dockerfile
for workflow in ci.yml build-release.yml; do
  expect "GO_VERSION in $workflow" "$(workflow_value "$workflow" GO_VERSION)" "$go_image" Dockerfile
done
for workflow in ci.yml build-release.yml vscode-extension.yml; do
  expect "NODE_VERSION in $workflow" "$(workflow_value "$workflow" NODE_VERSION)" "$node_image" Dockerfile.web
done
exit "$failed"
