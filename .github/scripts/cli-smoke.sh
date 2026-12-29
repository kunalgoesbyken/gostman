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

fixtures="$work/fixtures"
mkdir -p "$fixtures/bruno"
cat > "$fixtures/postman.json" <<JSON
{"info":{"name":"Postman smoke","schema":"https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},"auth":{"type":"bearer","bearer":[{"key":"token","value":"smoke-token","type":"string"}]},"item":[{"name":"List todos","request":{"method":"GET","url":{"raw":"http://127.0.0.1:$port/todos","protocol":"http","host":["127.0.0.1"],"port":"$port","path":["todos"]}}}]}
JSON
cat > "$fixtures/bruno/bruno.json" <<'JSON'
{"version":"1","name":"Bruno smoke","type":"collection"}
JSON
cat > "$fixtures/bruno/List todos.bru" <<BRU
meta {
  name: List todos
  type: http
  seq: 1
}

get {
  url: http://127.0.0.1:$port/todos
  body: none
  auth: basic
}

auth:basic {
  username: smoke-user
  password: smoke-pass
}
BRU
cat > "$fixtures/insomnia.json" <<JSON
{"_type":"export","__export_format":4,"resources":[{"_id":"wrk_1","_type":"workspace","name":"Insomnia smoke"},{"_id":"req_1","_type":"request","parentId":"wrk_1","name":"List todos","method":"GET","url":"http://127.0.0.1:$port/todos","authentication":{"type":"bearer","token":"smoke-token"}}]}
JSON
cat > "$fixtures/openapi.yaml" <<YAML
openapi: 3.0.3
info:
  title: OpenAPI smoke
  version: "1"
servers:
  - url: http://127.0.0.1:$port
paths:
  /todos:
    get:
      summary: List todos
      responses:
        "200":
          description: ok
YAML
cat > "$fixtures/smoke.har" <<JSON
{"log":{"version":"1.2","creator":{"name":"smoke","version":"1"},"entries":[{"startedDateTime":"2026-01-01T00:00:00.000Z","time":1,"request":{"method":"GET","url":"http://127.0.0.1:$port/todos","httpVersion":"HTTP/1.1","headers":[],"queryString":[],"cookies":[],"headersSize":-1,"bodySize":0},"response":{"status":200,"statusText":"OK","httpVersion":"HTTP/1.1","headers":[],"cookies":[],"content":{"size":0,"mimeType":"application/json"},"redirectURL":"","headersSize":-1,"bodySize":0},"cache":{},"timings":{"send":0,"wait":1,"receive":0}}]}}
JSON
cat > "$fixtures/smoke.http" <<HTTP
### List todos
GET http://127.0.0.1:$port/todos
Authorization: Bearer smoke-token
HTTP
cat > "$fixtures/smoke.hurl" <<HURL
GET http://127.0.0.1:$port/todos
HTTP 200
HURL
printf "curl -u smoke-user:smoke-pass http://127.0.0.1:%s/todos\n" "$port" > "$fixtures/smoke.curl"

fail() {
  echo "$1"
  exit 1
}

imported() {
  local name="$1" source="$2" expected="$3" credential="${4:-}"
  local out="$work/imported/$name"
  "$work/gostman" import "$source" --out "$out" > /dev/null 2> "$work/import.log" || { cat "$work/import.log"; fail "Importing the $name fixture failed."; }
  "$work/gostman" run "$out" > "$work/run.log" 2>&1 || { cat "$work/run.log"; fail "The imported $name fixture does not run."; }
  grep -qF -- "$expected" "$work/run.log" || { cat "$work/run.log"; fail "The run of the imported $name fixture does not show \"$expected\"."; }
  if [ -n "$credential" ]; then
    "$work/gostman" export "$out" --format curl --include-secrets --out "$work/export.sh" > /dev/null 2>&1 || fail "Exporting the imported $name fixture failed."
    grep -qF -- "$credential" "$work/export.sh" || { cat "$work/export.sh"; fail "The imported $name fixture lost its saved auth: no \"$credential\"."; }
  fi
}

imported postman "$fixtures/postman.json" "Postman smoke/List todos" "Authorization: Bearer smoke-token"
imported bruno "$fixtures/bruno" "Bruno smoke/List todos" "-u 'smoke-user:smoke-pass'"
imported insomnia "$fixtures/insomnia.json" "Insomnia smoke/List todos" "Authorization: Bearer smoke-token"
imported openapi "$fixtures/openapi.yaml" "OpenAPI smoke/List todos"
imported har "$fixtures/smoke.har" "GET /todos"
imported http "$fixtures/smoke.http" "smoke/List todos" "Authorization: Bearer smoke-token"
imported hurl "$fixtures/smoke.hurl" "1/1 checks"
imported curl "$fixtures/smoke.curl" "GET /todos" "-u 'smoke-user:smoke-pass'"

"$work/gostman" run "$fixtures/bruno" > "$work/run.log" 2>&1 || { cat "$work/run.log"; fail "A Bruno folder does not run in place."; }
grep -qF "Bruno smoke/List todos" "$work/run.log" || { cat "$work/run.log"; fail "The run of the Bruno folder does not show its request."; }
