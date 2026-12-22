#!/usr/bin/env bash
set -euo pipefail

port=4010
work="$(mktemp -d)"
mock_pid=""

cleanup() {
  if [ -n "$mock_pid" ]; then
    kill "$mock_pid" 2> /dev/null || true
  fi
  rm -rf "$work"
}
trap cleanup EXIT

go build -o "$work/gostman" ./cmd/gostman

"$work/gostman" mock examples/todo-api --port "$port" > "$work/mock.log" 2>&1 &
mock_pid=$!

ready=""
for _ in $(seq 1 50); do
  if curl -fsS -o /dev/null "http://127.0.0.1:$port/todos" 2> /dev/null; then
    ready=1
    break
  fi
  sleep 0.2
done
if [ -z "$ready" ]; then
  cat "$work/mock.log"
  echo "The mock server of examples/todo-api did not start on port $port."
  exit 1
fi

"$work/gostman" run examples/todo-api --env Mock

scripts="$work/scripts"
mkdir -p "$scripts/environments"
cat > "$scripts/gostman.yaml" <<'YAML'
format: gostman-workspace
version: 1
YAML
cat > "$scripts/environments/Mock.yaml" <<YAML
id: env-mock
name: Mock
variables:
  baseUrl: http://127.0.0.1:$port
YAML
cat > "$scripts/List todos.yaml" <<'YAML'
id: req-list-todos
name: List todos
order: 1
method: GET
url: "{{baseUrl}}/todos"
preScript: |
  env.set("seen", "yes")
postScript: |
  test("the script engine ran the pre-request and post-response scripts", () => {
    expect(env.get("seen")).to.equal("yes")
    expect(res.status).to.equal(200)
    expect(res.body).to.be.an("array").that.is.not.empty
  })
YAML

"$work/gostman" run "$scripts" --env Mock
