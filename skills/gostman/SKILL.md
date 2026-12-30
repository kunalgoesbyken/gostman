---
name: gostman
description: Call and test HTTP, GraphQL and gRPC APIs through Gostman instead of curl, so credentials stay out of the conversation. Use when asked to call an API endpoint, check that an API still works after a change, run API tests or a collection, import an OpenAPI spec, Postman collection or curl command, compare a response with a saved example, mock an API, or load test an endpoint, and a Gostman workspace (a folder with gostman.yaml) or the gostman command is available.
---

# Gostman

Gostman keeps API requests as YAML files in a workspace folder (`gostman.yaml` at its root). Credentials live in variables written as `{{name}}`; Gostman fills them in and hides their values in everything it returns.

## With the MCP server

If the `gostman` MCP tools are available, use them instead of curl and instead of the command line:

1. `list_requests` to find saved requests, `get_request` to read one.
2. `send_request` with `request` (an id, a name, or `folder/path/Name` as `list_requests` shows it) for a saved request, or `url` for an ad hoc one. Use `select` (a JSONPath) to keep large bodies small.
3. `run_folder` to check that an API still works, with `tags`, `data` or `iterations` when needed. `list_flows` and `run_flow` run a saved flow, a chain of requests with loops and conditions.
4. `last_response` to look at a response again without resending, and to compare it with a saved example (`shape_only` ignores changing values such as ids). `history` lists the calls this session sent, newest first.
5. `save_request` to keep a useful request, with `tags`, `assertions` and `extractors`; `import_requests` to add requests from a spec, a collection or a curl command; `set_variables` for plain values such as `baseUrl`.
6. `list_environments` to see which variables are defined, `set_environment` to choose one such as Local or Staging. Values written with `set_variables` apply once their environment is active.
7. `lint_spec`, `scan_secrets`, `start_mock`, `load_test` as their names say.

## With the command line

```bash
gostman send --workspace api "Users/Get user" --select '$.id'
gostman send --json GET http://localhost:8080/health
gostman run api --tags smoke --reporter json
gostman import openapi.yaml --out api
gostman lint openapi.yaml
gostman scan api
gostman diff old.yaml openapi.yaml --fail-on breaking
gostman negative api --env Staging --allow-host staging.example.com
gostman fuzz openapi.yaml --base-url http://localhost:8080 --seed 7
gostman run api --every 5m --times 12
gostman history api
```

A spec designed in the app is the plain file `specs/<name>.yaml` (or `.json`) of the workspace, so these commands take it as they take any spec; edit that file for a design-first change and run `lint` and `diff` on it. `diff` lists breaking changes between two OpenAPI specs. `negative` and `fuzz` send altered or schema-derived requests for real, so point them at a test or staging server; only localhost and `--allow-host` hosts are contacted, and the developer must ask for them. `run --every <duration>` repeats a run (with `--times`, `--until-fail`, `--notify`), and `history` shows the saved runs. Other `run` flags: `--contract spec.yaml --coverage --min-coverage 80` (OpenAPI coverage), `--update-snapshots` (rewrites stored snapshot checks; only when asked), `--data` with CSV, JSON or XLSX, `--redact` (on by default in CI), `--strict` (fails a passing run that left something unchecked) and `--retry n`.

Flows (`flows/*.yaml` in a workspace) chain saved requests with retries, other steps on failure, conditions (nestable `match`/`conditions` groups) and loops, run requests or flows at the same time (`kind: parallel` with `until` over branch states and `timeoutMs`), and declare typed run-scoped `variables` (inputs with `input: true`, given with `--var`) and `outputs`. `gostman flow list --workspace api` lists them and `gostman flow run Checkout --workspace api --env Local` runs one with the same flags, reports and exit codes as `gostman run`; a failure the flow handles does not fail it. Conditions in a flow are request checks (`res.body.state` `eq` `ready`), never JavaScript.

`gostman send` prints only the body, or the `--select` match, on stdout and its JSON summary on stderr. `gostman send --json` prints one JSON document on stdout; the body is in `body.text`, with `body.encoding` (`utf8` or `base64`). Exit codes: 0 passed, 1 a check, a script or an MCP tool call failed, or the run was interrupted, 2 the command or input is wrong, 3 a request got no response: it could not be sent, the connection failed or timed out. Each `gostman send` starts afresh, so a variable extracted by one `send` is not there for the next; pass it with `--var name=value` or use `gostman run`. `gostman help` lists every flag.

## Rules

- Write `{{name}}` wherever a credential or environment-specific value belongs. Never put a token, password or key into a request, a command line or a file.
- A value shown as `{{name}}` or `{{redacted:...}}` was hidden on purpose. Keep using `{{name}}`; do not try to recover the value.
- Never pass `--reveal` to `gostman send`. It exists for people and CI scripts and prints secret values in plain text, which would put them in the conversation. To use a value from one response in another request, run both in one `run_folder` or `gostman run`, or let an extractor store it as `{{name}}`.
- Agent sessions reach only localhost, the hosts of requests the developer wrote and the hosts the developer allowed. If a host is refused, tell the developer which host: they can press Allow for it under Agent activity, Hosts in the Gostman app (no restart needed) or start the server with `--allow-host <host>`. A variable that holds a host does not allow it. Do not run `gostman hosts allow` yourself and do not work around the refusal with curl.
- A secret is filled in only for an address (scheme, host and port) where one of the developer's own requests sends it; `localhost` and `127.0.0.1` count as different addresses. Elsewhere its placeholder is sent as written and the result lists it under `withheld`. Send the developer's request instead, or ask the developer to save a request that sends the secret to that address; changing a request's host or adding a `{{placeholder}}` to it makes it yours, not the developer's. A request that became yours no longer sends literal credentials from the developer (also listed under `withheld`), and cookies go back only to the address that set them. New requests from `save_request` inherit folder and collection auth.
- Secrets come from the developer: `--var-from-env NAME`, `--env-file`, or a secret manager with `--secrets`. Ask for them; do not invent values.
- An environment the developer marked protected is refused with an error naming it. Do not try to get around it: ask the developer to start the server with `--allow-protected` if you should send to it.
- A `{{name}}` that no variable defines is sent as written, and the `send_request` result lists it under `unresolved`. Check `list_environments`, or pass the value in `variables`, before changing the request.
- Other agents may edit the same workspace. `get_request` returns a `revision`; `save_request` and `set_variables` are refused when the item changed since you read it, so read it again and merge. `changes` lists what agents saved recently.
- To log in, give the login request an extractor, such as `save_request` with `{"extractors": [{"name": "token", "source": "body", "expression": "$.token"}]}`, and send it. Later requests use `{{token}}`; never copy a token from a response into `variables`.
- A 4xx or 5xx status is not a failure by itself. Add an assertion when a check is wanted, with `save_request` and `{"expression": "res.status", "operator": "eq", "value": "200"}`; expressions start at `res`, such as `res.body[0].id`. `assertions` replaces the request's checks, so keep the ones `get_request` shows.
- No workspace yet? `gostman init` creates one and prints how to register the MCP server.
