# Command line

The Windows installers put it in a `cli` folder inside the install folder and can add that folder to the PATH. Each release also includes `gostman-cli-<os>-<arch>` archives with a single `gostman` binary. With Go installed, `go install github.com/kunalgoesbyken/gostman/cmd/gostman@latest` installs it, and `go build ./cmd/gostman` builds it from a checkout.

On macOS the binary is not notarized: run `xattr -d com.apple.quarantine gostman` once.

![gostman run printing one line per request with its method, name, status, time and checks, the resolved URL under it, and a summary](../screenshots/term-run.webp)

## Commands

```bash
gostman run orders-api --env CI --var-from-env API_TOKEN --reporter junit --output report.xml
gostman flow run Checkout --workspace orders-api --env CI
gostman send --workspace orders-api "Create user" --select '$.id'
gostman mock orders-api --port 4010
gostman tui orders-api
gostman capture --upstream https://api.example.com --workspace orders-api
gostman docs orders-api --output docs.html
gostman import postman_collection.json --out orders-api
gostman export orders-api --format openapi --out openapi.json
```

- `run` takes a workspace folder, a Gostman export or a Bruno collection folder (converted in memory, see [Coming from Bruno](coming-from-bruno.md#try-it-on-the-bruno-folder-first)); a Postman collection, an Insomnia export, a `.http` or `.rest` file and a `.hurl` file are converted in memory the same way, so `gostman run collection.json --env-file environment.json` works without an import step (see [Running a file from another tool](#running-a-file-from-another-tool)); a file from any other tool is named by its format with the next step, `gostman import <file> --out <folder>`. It sends every request in order with its scripts, extraction rules, cookies, OAuth 2.0 tokens and checks. It exits 0 when everything passed, 1 when a check failed, 2 when the command or input is wrong and 3 when a request got no response; see [Exit codes](#exit-codes). A 4xx or 5xx status alone is not a failure; add a check such as `res.status equals 200`. Under each request the text report prints the URL that was sent, with variables filled in and secrets shown as `{{name}}`: values of variables whose names look secret (such as `apiKey` or `password`), values read from secret managers, OAuth 2.0 tokens and query parameters with such names. The JSON report keeps the URL as written in `url` and adds the sent one as `resolvedUrl`; the HTML report shows both. Requests run in the order the sidebar shows, where requests and subfolders share one order in each folder, and a `setNextRequest` loop stops after a pass has sent 1000 requests more than it holds; see [Run requests](runner-load-and-scan.md#run-requests).
- `flow run` runs a [flow](flows.md) of a workspace or export by its name, its id or its YAML file, and `flow list` prints the flows; see [Flows](#flows).
- `send` sends one saved request, named by its id, its name or its full `Folder/Name` path, or an ad hoc one (`gostman send GET https://example.com -H 'Accept: application/json'`; a curl command is refused with a message, because `send` takes a method and a url: put the command in a file and use `gostman import <file> --out <folder>` first), and prints only the response body on standard output, or only the selected value with `--select`, so `gostman send "Users/Get user" --select '$.id' | xargs ...` works; the short JSON summary and any warnings go to standard error (when standard error is a terminal the summary leaves out the `localized` message codes of the `proxy` object; redirected, it is unchanged). A 4xx or 5xx answer exits 0; `--fail` makes `send` exit 1 for a status of 400 or higher (a request that got no response still exits 3). With `--json` standard output gets a single JSON document instead, with the body in `body.text` and its encoding (`utf8`, or `base64` for binary bodies) in `body.encoding`, so the output can go straight into `jq`: `gostman send --json GET https://example.com | jq -r .body.text`. `-d` or `--data` gives an unsaved request a body, `--select '$.path'` prints only that part of a JSON body, `--max-body n` prints at most n bytes of the body (default 8192), and `--include-headers` adds the response headers to the summary. When the server answered but the body stopped arriving, the summary keeps the status and `statusCode`, `failed` is true, an `incomplete` line says what happened, such as "The server answered 502, then the connection closed after 28 of 1000 bytes.", and the body part that arrived is printed. The `contentType` in the summary is the type the app shows: a body that is valid JSON reports `application/json` even when the server labelled it `text/html`, and the `--select` filter reads it either way. `last_response` in [`gostman mcp`](agents.md) reports the same. A `timings` object in the summary and in `last_response` gives the time of each phase in milliseconds: `dnsMs`, `connectMs`, `tlsMs`, `firstByteMs` and `downloadMs`, added up over the redirects that were followed. A phase that did not happen is left out, so a reused connection has no `dnsMs`, `connectMs` or `tlsMs`, and `timings` is missing when nothing was measured. Secret values in the output are shown as `{{name}}`, the same ones `run --redact` hides (see [Variables](#variables)), including a secret that a script or extract rule of the request stored, such as a login token; other values, such as `baseUrl` in the resolved URL, stay readable. `--reveal` prints secrets as they are, so `TOKEN=$(gostman send Login --select '$.token' --reveal)` hands a token to the next command; anything that can read the output, such as a CI log, then sees the secret, so keep it out of logs and never give it to a coding agent.
- `mock` serves the saved examples of a workspace on `127.0.0.1` (a request picks another example of its route with the `x-mock-response-name` or `x-mock-response-code` header, see [Examples and the mock server](workspaces-and-mock.md#examples-and-the-mock-server-desktop)); `--openapi spec.yaml|url` serves a spec's operations instead or as well, `--delay`, `--delay-max`, `--error-rate` and `--error-status` add latency and failures, and `--log` prints each request's headers and body with credentials masked. `--port` sets the port (default 4010) and `--env name` picks the environment for `{{variables}}` in URLs; the collection variables and the `.env` file count too, and a variable in the path matches any value. A route that has no saved example says so, and the command prints how to get one: save a response in the app, record it with `gostman capture --upstream <url> --workspace <folder>`, or serve a spec with `--openapi`. `--cors` answers browser pages served from `localhost`, and `--cors-origin https://app.example.com` (repeatable) allows another exact origin.
- `capture` forwards everything sent to `127.0.0.1:4020` on to one API, prints each call, and with `--workspace` saves each new method and path as a request with its response as an example. `--port` changes the port and `--folder name` saves into that top-level folder of the workspace. `--rules file.yaml` applies [capture rules](workspaces-and-mock.md#capture-rules) (only from the file you name; a workspace's own `.gostman/capture.yaml` is never read, since rules can send traffic to another host), and `--har out.har` writes the captured calls as a HAR 1.2 file when you press Ctrl+C; the values of secret headers (`Authorization`, cookies, API key and token headers) and of query parameters named like a secret show as `***` in it.
- Every command that takes a workspace folder or export file also accepts it as `--workspace <path>`, and `run`, `scan`, `negative`, `docs` and `load --request` use the current folder when it is a workspace and no path is given. `--out` and `--output` are the same flag in `run`, `docs`, `import` and `export`, and `--json` is `--reporter json` in `run`, `load`, `scan`, `lint`, `negative` and `fuzz`. Running `gostman` or `gostman help` lists every command in one line each.
- `tui` opens a workspace in the terminal to browse, edit, send and commit; see [gostman tui](#gostman-tui).
- `load` sends one saved request many times and reports latency and errors; see [Load testing](#load-testing).
- `scan` looks for secrets in a workspace or export; see [Secret scanner](#secret-scanner).
- `lint` checks an OpenAPI spec for problems; see [Linting an OpenAPI spec](#linting-an-openapi-spec).
- `diff` compares two OpenAPI specs and lists breaking changes; see [Comparing two OpenAPI specs](#comparing-two-openapi-specs).
- `negative` sends altered copies of the saved requests and reports answers that look wrong; see [Negative tests](#negative-tests).
- `fuzz` sends inputs derived from the schemas of an OpenAPI spec and reports 5xx answers, timeouts and contract violations; see [Fuzzing from an OpenAPI spec](#fuzzing-from-an-openapi-spec).
- `docs` writes the collection as one self-contained HTML page, to stdout or to `--output file`. `--title` sets the page title (default `API documentation`), `--no-examples` leaves out saved example responses and `--playground` adds a **Try it** panel, `--logo` and `--accent` brand the page, and `--versions` or `--all-tags` build one page per Git version; see [Generated documentation](#generated-documentation).
- `relay` lets the web app send its requests from your computer; see [Local relay for the web app](#local-relay-for-the-web-app).
- `serve` serves the web app and its proxy from your own server; see [Self-hosted web app](#self-hosted-web-app).
- `import` and `export` convert a workspace from and to other tools' formats; see [Import and export](#import-and-export).
- `init [folder]` creates an empty workspace and prints how to import a collection into it, run it and browse it with `gostman tui`, and how to register `gostman mcp` with a coding agent, using the workspace's absolute path. `gostman import <file> --out <folder>` accepts a workspace that `init` has just created. When the folder already holds other files, such as a repository root, the workspace goes in a `gostman` folder inside it; nothing is overwritten. `--skill` also writes the Gostman [Agent Skill](agents.md#agent-skill) to `.claude/skills/gostman/SKILL.md`. `--ci github|gitlab|azure|circleci|bitbucket` also writes a starter pipeline in the current folder, never over an existing file; see [Starter pipelines and pre-commit](ci.md#starter-pipelines-and-pre-commit).
- `mcp` serves a workspace to a coding agent; see [Use from a coding agent](agents.md).
- `version` prints the version on standard output. When the Gostman app is installed beside the command (the `cli` folder of the Windows installers) and is newer, a warning that the command is older goes to standard error; `tui` shows the same warning in its status line and in its help, and `mcp` at start. See [Keeping gostman up to date](agents.md#keeping-gostman-up-to-date).
- `hosts [folder]` lists the hosts a running `gostman mcp` refused to an agent and the hosts you allowed for the workspace; `hosts allow <host>` allows one after you confirm it (a terminal is required) and `hosts revoke <host>` takes it back. Allowed hosts live in the Gostman data folder, not in the workspace; see [Allow a refused host](agents.md#allow-a-refused-host).
- `changes [folder]` lists what agents saved in the workspace, oldest first, from `.gostman/changes.jsonl`. `--since 5m` sets how far back to look (default `1h`), `--mine --session NAME` keeps one session's changes (`GOSTMAN_SESSION` supplies the name) and `--json` prints the entries with a summary line each; see [Safety](agents.md#safety).
- `history` lists the runs saved by `--every` and `--record`, with the pass rate and each request's failures and 50th and 95th percentile duration; see [Scheduled runs](#scheduled-runs).

## Running a file from another tool

A Postman collection (v2.0 or v2.1), an Insomnia export, a `.http` or `.rest` file and a `.hurl` file can be given to the commands that take a workspace folder or export file: `run`, `send --workspace`, `load`, `negative`, `scan`, `docs`, `flow list` and `tui`. The file is converted in memory on every call, as a Bruno folder is, and nothing is written next to it. The import warnings and skipped items are printed before a run and shown in `tui`, as for Bruno. Folder names start with the collection's name, as after an import: `--folder "Shop/Orders"`.

- `gostman run collection.json --env-file environment.json` runs a Postman collection with its environment. `--env-file` also takes a Postman environment or globals file: its enabled variables are set like `--var` and count as secret, and a script can still change them during the run, as in Newman.
- For a `.http` or `.rest` file, the `.env` file in the same folder is read for `{{$dotenv NAME}}`. It is never read for the other formats, so a downloaded collection cannot pick up your secrets.
- A `< body.json` line of a `.http` file (`<@` for one with variables) and a `file,body.json;` body of a `.hurl` file become `{{$file(body.json)}}`, which is read with `--allow-files` from the folder of the file and cannot leave it. Files attached to a Postman or `.http` form, and a Postman body from a file, are not read: the warning says which requests.
- Scripts run as they do in a converted Bruno folder.
- A file with no requests exits with 2. A file over 128 MB is refused.
- Commands that write into the collection, such as `run --update-snapshots`, refuse these files with a message, and `mcp` needs a folder. OpenAPI, Hoppscotch, Thunder Client, HAR and the other formats still need `gostman import <file> --out <folder>` first, and the message says so.

## Flags for run and send

A [linked request](collections-and-git.md#link-a-request-in-another-place) runs as the request it points at, under the link's own name and folder, in `run`, `send`, `flow`, `mock`, `docs`, `export` and the agent tools. A link whose source is missing, is itself a link, or points at itself is reported as a failed request with a message that names it; the rest of the run carries on.

`gostman help` lists every command and flag; `gostman help run` or `gostman run --help` shows one command. A usage error ends with the line that shows the help of the command you ran, and `gostman help <name>` with a name that is not a command exits 2.

### Variables

`--var name=value` sets a variable and `--var-from-env NAME` reads it from the environment, so secrets stay out of the files; it also fills `{{process.env.NAME}}`, so a collection that reads its secrets that way runs in CI, and the value counts as secret. A `{{name}}` that nothing defines is sent as written; `run` (at the first request that uses it) and `send` print a `warning:` line on standard error that names it, and the output of `send` lists it under `unresolved`. Values given on the command line win over every variable saved in the collection, a request's own Vars included, such as the path parameters an OpenAPI import fills in: `--var id=7` sends `/pets/7` even though the request saves `id: 0`. `{{?name}}` placeholders are asked for in a terminal: `send` and `run` (but not `flow run`) prompt for each name that `--var`, `--var-from-env`, `--env-file` or a data file does not give, and `--no-prompt` leaves the placeholder as written; nothing is asked when standard input or output is redirected (see [Prompt variables](variables.md#prompt-variables)). Each `send` starts afresh: variables extracted by an earlier `send` are not kept, so pass them with `--var` or use `run`. `--redact` replaces the secret values in a report with `{{name}}` (it is on by default when a CI service is detected, see [Secrets in CI](ci.md#secrets); `--redact=false` turns it off): variables marked secret, variables whose names look sensitive (such as `token`, `password` or `api_key`), values read from a secret manager, values passed with `--var-from-env` or read from `--env-file`, OAuth 2 tokens, credentials in auth settings and headers, and cookies. Other values, such as `baseUrl`, stay readable, so the resolved URL under each request is still useful. Values passed with `--var` are not treated as secret; pass secrets with `--var-from-env` or `--env-file`.

### Environments

`--env name` picks the environment; without it, `run`, `send`, `load` and `mcp` use the first environment of the collection. In an export from the app, an environment can belong to one collection (a top-level folder, see [Environments per collection](variables.md#environments-per-collection)), and each request uses its own collection's environment, as in the app. Without `--env`, that is the collection's first own environment, or the first shared one for a collection without its own. `--env Local` picks each collection's own `Local`, or the shared `Local` for a collection without one; if a collection that has environments of its own has neither, the run stops before sending anything and names it. With `--folder`, `run` uses one environment for the whole run, chosen from the shared environments and those of that folder's collection (the collection's first without `--env`); `--env "Orders API/Local"` names one environment of one collection. When two environments in the same place have the same name, for example after importing the same environment twice, `--env` stops and lists their ids; rename one of them. An environment that inherits from another gets its parents' variables first (see [Inheriting from another environment](variables.md#inheriting-from-another-environment)); if its chain is broken (a loop, a missing parent, more than 5 levels of parents, or a parent from another collection), the run stops before sending anything and the error names the environment and the link.

### Protected environments

An environment marked **Protected** in the app (`protected: true` in its file, see [Protected environments](variables.md#protected-environments)) is refused by `run`, `send`, `flow run`, `load`, `negative` and `mcp` unless the command has `--allow-protected`. Nothing is sent, the message names the environment and the command exits 2. This includes an environment that inherits from a protected one, and the choice made without `--env`.

```bash
gostman run api --env Production
gostman: environment "Production" is protected; pass --allow-protected to send requests to it
gostman run api --env Production --allow-protected
```

Environments that are not marked behave exactly as before, and `--allow-protected` changes nothing for them, so one command line can serve several environments. The command line cannot ask a question the way the app does, and a script or a pipeline that sends to a protected environment by accident is the case the mark is for, so it refuses rather than only warning. A pipeline that already runs against an environment you now mark has to add the flag, for the GitHub Action through `extra-args: --allow-protected`.

### Secret managers

An environment variable can read its value from HashiCorp Vault (KV 1 and 2), AWS Secrets Manager, Azure Key Vault, Google Cloud Secret Manager, 1Password, Bitwarden or Bitwarden Secrets Manager. The collection stores only a reference (connection name, path, field, version); the connection is yours. Connections named `vault`, `aws`, `azure` or `gcp` read the standard variables: `VAULT_ADDR`, `VAULT_TOKEN` (or `VAULT_ROLE_ID` with `VAULT_SECRET_ID`), `VAULT_NAMESPACE`; `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`; `AZURE_KEYVAULT_URL` with `AZURE_ACCESS_TOKEN` or `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`; `GOOGLE_OAUTH_ACCESS_TOKEN` (for example from `gcloud auth print-access-token`) and `GOOGLE_CLOUD_PROJECT`. Connections named `onepassword`, `bitwarden` or `bitwarden-secrets` run `op`, `bw` or `bws` and read `OP_SERVICE_ACCOUNT_TOKEN` and `OP_ACCOUNT`; `BW_SESSION`; `BWS_ACCESS_TOKEN` and `BWS_SERVER_URL`. `GOSTMAN_SECRETS_<NAME>_COMMAND` says where the tool is when it is not on the `PATH`. A connection named after its kind is used only when at least one of its variables is set; otherwise declare it with `GOSTMAN_SECRETS_<NAME>_KIND`. KeePassXC connections only work in the desktop app. Another name such as `prod-vault` is set up with `GOSTMAN_SECRETS_PROD_VAULT_KIND=vault` plus `GOSTMAN_SECRETS_PROD_VAULT_ADDRESS`, `..._TOKEN` and so on. Secret references are only read when the run opts in with `--secrets`, also written `--allow-secret-managers` (credentials from the process environment) or `--secrets-env-file secrets.env` (the same variables from a KEY=value file; the process environment wins), so a collection you did not write cannot use the credentials of your shell or CI job. A reference that cannot be read stops the run before anything is sent. Values are replaced in `--redact` reports and in `send` and `mcp` output. Even with the flag, a collection chooses which paths are read, so only pass it for collections you trust. The apps resolve references in the desktop app only, from connections set up under Secret managers; the web version cannot reach them.

### Reading files

`--allow-aws-profiles` lets AWS Signature V4 requests that name a **Profile** read your AWS files (`~/.aws/credentials` and `~/.aws/config`, or the files named by `AWS_SHARED_CREDENTIALS_FILE` and `AWS_CONFIG_FILE`), use the cached `aws sso login` token and run the profile's `credential_process`. It is off by default, so a collection you did not write cannot sign requests with your AWS credentials. Without it, such a request stops with a message. See [AWS profiles](requests-and-responses.md#aws-profiles).

`--allow-files` lets `{{$file(path)}}` and `{{$fileBase64(path)}}` read files for `run`, `send` and `load`; paths start at the workspace folder or the folder of the export file, or the current folder for a request given as a method and a URL, and cannot leave it. It also lets a request attach a file from that same folder, as in a multipart body. It is off by default, so a collection you did not write cannot send your files. `--allow-sockets` does the same for raw TCP, UDP and NATS requests, which `run`, `send`, `load` and `tui` refuse without it. See [Reading files](variables.md#reading-files).

### Data-driven runs

`--data users.csv` (header row, UTF-8, quoted fields may hold commas and line breaks) or `--data users.json` (an array of objects) or `--data users.xlsx` (first sheet, header row) runs the whole collection once per row. A row's columns become variables that win over request, folder and environment variables and over `--var`; every value from a CSV is text. `iteration` (from 1) and `iterationCount` are set for scripts and `{{iteration}}` in requests. `--iterations n` repeats a run n times, or uses only the first n rows. Values that scripts and Extract rules write carry over to the next iteration, as in the app and in Postman; only the row's own columns change from one iteration to the next.

`--row-label case` names each iteration in every report by that column of its row, so a failed check reads `Login [iteration 3: expired token]` in the text, JUnit, Markdown and HTML reports instead of only the number, and the JSON report adds `label`. Line breaks, runs of spaces and control characters in the value become one space, and a row with the column empty keeps only its number. The column must exist in the data file. Label with a column that holds a description, not a secret: `--redact` hides the label only when its value is also a secret it knows. Monitor records (`--every`, `--record`) and their webhooks scrub the label like the rest of the record.

`--row 3` reruns only row 3 of the data file (row 1 is the first row after the header), and `--row 3,7` or a repeated `--row` runs several, in file order. Each keeps the iteration number and the `iteration` and `iterationCount` it had in the full run, so the report names match the failing run and the row's requests are sent the same way. Values that earlier rows' scripts or Extract rules wrote in a full run are not there, so a row that depends on them needs its rows before it as well. `--row` needs `--data` and cannot be combined with `--iterations`; a row number the file does not have exits 2.

### Parallel runs

`--parallel n` sends up to n requests of an iteration at once; iterations run one after another, as in the app's runner. Requests that run side by side see a value another one wrote only if it finished first, so use it for independent requests, and a script cannot change the order (`setNextRequest` with a name stops the run; `setNextRequest(null)` still ends the iteration). Variables, cookies and OAuth 2 tokens are shared between workers, and a token is fetched once.

### Tags

`--tags smoke,api` runs only requests that have at least one of the tags (a request also has the tags of the folders it is in), and `--exclude-tags slow` skips requests that have any of them. Both take a comma list and can be repeated, ignore case, and combine with `--folder` and `--only`: a request runs only when it passes every filter. When nothing is left, the run exits 2.

### Reports

`--reporter text|json|junit|html|markdown`, or `format:file` to write that report to a file. Repeat it to write several reports in one run: `--reporter text --reporter junit:report.xml --reporter html:report.html`. At most one reporter can go without a file, and it prints to stdout; when every report goes to a file, the text summary is printed. `--output file` names the file of the reporter given without one, so `--reporter junit --output report.xml` works as before. `--reporter html:report.html` writes one self-contained page with a summary, every request's timing, checks, request and response, and a filter for failures; response bodies are included, so add `--redact` before sharing it. `--reporter markdown:summary.md` writes the counts and every failed check as Markdown for a CI job summary or a pull request comment. The desktop and web runner dialogs take a data file and a parallel count the same way and can download the same report. Colour is on when the output is a terminal, can be forced with `FORCE_COLOR=1` (for example in CI logs), and is always off when `NO_COLOR` is set. Every command also takes `--color auto|always|never` and `--no-color` (the same as `--color never`); `always` and `never` win over `FORCE_COLOR` and `NO_COLOR`, and `auto` leaves them in charge. The choice affects the text report of `run` and the theme of `tui`.

![One run writing a text summary to the terminal, a JUnit file and an HTML report](../screenshots/term-reports.webp)

### Comparing with the previous run

`--compare last` prints what changed since the last run saved for the same target (the collection, `--folder` or flow), then saves this run for the next time; `--no-record` compares without saving, so the baseline stays where it was. `--compare report.json` compares with a JSON report written by `--reporter json:report.json`, which is how a CI job can keep a baseline as an artifact, since the saved history lives in `.gostman/runs/` and is gone with a fresh checkout. Requests are matched by id, so renamed, moved and same-named requests stay apart, and the iteration of a data file is part of the match. For each request it prints a status change, a pass/fail change, a duration that moved by at least 100 ms and 50%, checks that started or stopped failing, and requests added or removed:

```text
Compared with the previous run (2026-12-22 15:31:15)
  regression  A/Items  status 200 -> 500; passed -> failed; now failing: res.status equals 200
  regression  A/Slow   15ms -> 400ms (slower)
  added       A/New    not in the previous run: 200, 15ms
2 regressions, 2 changed, 1 added, 0 removed, 7 unchanged
```

It goes to stderr, after the report. The exit code does not change unless you add `--fail-on-regression`, which exits 1 when the run itself passed but a request newly fails, a check newly fails, the status code of a request that answered below 400 changed, or a request got slower. With no previous run, it says so and exits as the run does. A damaged saved run is skipped and the one before it is used. When the history folder cannot be read, or a run has more than 20,000 requests, nothing is compared and `--fail-on-regression` exits 1. A request that goes from an error to a success, such as 401 to 200, is listed but is not a regression; add a check on the status when it has to stay an error. The comparison uses the saved summary, never response bodies; a saved run from an older version has no request ids, so its requests are matched by name and the output says so. `--compare` does not apply to `--every`; `gostman history` shows the trend over the saved runs.

### Contract checks

`--contract openapi.yaml` (a file or an `http(s)` address) checks every HTTP response of the run against the spec: the status is documented for the operation with the same method and path, the content type is documented for that status, and a JSON body matches the response schema. Each check is reported like any other check, named like `Status 200 is documented for GET /pets/{id}`, with `"kind": "contract"` in the JSON report, so a mismatch fails the run; the text summary adds a Contract line. A response whose path matches no operation gets a warning line instead of checks. Without the flag, runs are unchanged. The app runs the same checks for folders linked to a spec; see [Contract checks](import-export-and-specs.md#contract-checks).

### Snapshot checks

A request with a **matches snapshot** check (see [Checks](requests-and-responses.md#checks)) compares the response with the stored copy on every run, in the app's Runner and in `gostman run`. `gostman run shop --update-snapshots` replaces the stored value of each snapshot check that failed with what the response returned, writes the request files of the workspace folder, and passes those checks in that run; it prints `updated 2 snapshots in shop` to stderr. Ignored paths and the ignore-order setting are kept, and ignored values, fields with credential-like names and token-like strings are not written. Before writing, the content is checked against every secret value the run knows (variables, secret marks, sign-in tokens, data-file values, values captured while it ran); if one is found, nothing is written and the command exits with status 2. With this flag the report is redacted as with `--redact`. Review the change with `git diff` before committing. The flag needs a workspace folder; it exits with status 2 for an export file or a flow.

### OpenAPI coverage

A response key of the spec that is not a three-digit code, `1XX` to `5XX` or `default` is left out of the contract and of the coverage, and a warning names it. A spec that is too large or nested too deeply to read in full gets a warning too, because the schemas past that point accept any response.

With `--contract`, the report also says how much of the spec the run exercised. An operation counts as covered when at least one response came back for a request that matches it, and each status the spec documents for it counts as covered when a response with that status came back (a `2XX` or `default` entry is matched the same way as in the contract checks). The text summary gets a line such as `Coverage  7 of 12 operations (58.3%), 10 of 25 documented responses (40.0%)`.

- `--coverage` also lists the operations that were not called and the documented statuses that never came back.
- `--min-coverage 80` fails the run with exit status 1 when fewer than 80 percent of the operations were called, and prints `gostman: operation coverage is 58.3% (7 of 12 operations), below the required 80.0%` to stderr. The percentage counts operations, not statuses.
- Both flags need `--contract` and exit with status 2 without it.

The JSON report has a `coverage` object (`operations` and `responses` with `total`, `covered` and `percent`, and one entry per operation with its documented statuses), every result names its `operation`, the HTML report has an **OpenAPI coverage** section, and the JUnit report carries the totals as `openapi.operations.*` and `openapi.responses.*` properties on the first test suite. Responses of gRPC, MCP and other non-HTTP requests are not counted.

### Proxies and certificates

`run`, `send`, `load` and `mcp` take `--cacert ca.pem` (PEM or DER, trusted as well as the system's certificates; repeatable), `--client-cert cert.pem --client-key key.pem` (presented to every host), `--client-cert client.p12` or a PEM file that holds the key (no `--client-key`), `--client-cert api.example.com=cert.pem,key.pem` or `api.example.com=client.p12` (presented to that host only; `*.example.com` covers subdomains; repeatable), `--client-cert-pass-env NAME` (the passphrase of encrypted keys and PFX/P12 files, read from that environment variable), `--proxy http://user:pass@proxy:8080` (`http`, `https`, `socks5` or `socks5h`, or `pac:<address>`, `system`, `none`; it wins over a proxy set on a request or folder) and `--noproxy localhost,*.internal.example.com` (hosts that skip `--proxy`), `--resolve api.example.com:443:203.0.113.10` (connect that host and port to that address; repeatable) and `-4` or `-6` (IPv4 or IPv6 only). Without `--proxy`, the proxy of the request or folder is used, then the standard `HTTPS_PROXY`, `HTTP_PROXY` and `NO_PROXY` variables, then the operating system's proxy; Go never sends `localhost` or `127.0.0.1` through the variables. `send --json` and the run report carry a `proxy` field that says which proxy was used and why; see [Proxy for one request or folder](secrets-and-network.md#proxy-for-one-request-or-folder). A workspace folder's `network` section in `gostman.yaml` is applied first and the flags win over it; see [Network settings for a collection](secrets-and-network.md#network-settings-for-a-collection). The same settings apply to gRPC, OAuth 2 token requests and `sendRequest` in scripts. A missing file, a file that is not a certificate, or a wrong or missing passphrase exits 2 before anything is sent.

### Simulating a network

`run`, `flow run` and `send` take flags that send every request over a slower or less reliable link. They override what requests and folders save, so one command can test the same collection on a good and a bad connection.

```bash
gostman run orders-api --network slow3g
gostman run orders-api --latency 500 --down 100 --up 50
gostman run orders-api --drop-rate 20 --seed 42
gostman send --network offline GET https://example.com/health
```

- `--network <preset>` is `fast3g`, `slow3g`, `latency`, `flaky` or `offline`; `none` turns a saved simulation off for this run.
- `--latency <ms|time>` adds that much to every round trip (a bare number is milliseconds; `500ms` and `1s` work too), `--down <kbit/s>` and `--up <kbit/s>` limit the speed (0 is unlimited) and `--drop-rate <percent>` drops that share of requests. Giving any of them is custom conditions.
- `--seed <number>` makes the drops repeat. Without it a seed is chosen and printed to stderr with the conditions, so a failing run can be repeated with `--seed`. With `--parallel`, requests draw from one seeded sequence in the order they are sent.
- `--network` takes a preset on its own: combining it with `--latency`, `--down`, `--up` or `--drop-rate`, an unknown preset, a value out of range, or `--seed` without any conditions exits with status 2. So does any of these flags with `--every`, because a monitor must not report simulated failures.
- The names follow `gostman mock`, whose `--delay` and `--error-rate` add latency and failures on the server side; `--delay` of `run` is the pause between requests and is unrelated.
- A request's timeline and its `simulated` object in `send --json` show what the simulation added. What is covered and why load tests ignore it: [Simulating a slow or flaky network](secrets-and-network.md#simulating-a-slow-or-flaky-network).

### OAuth 2 sign-ins

Kerberos (Negotiate) auth works in `run`, `flow run`, `send` and `mcp`, with the ticket of your own session: `kinit` first on macOS and Linux (`KRB5CCNAME`, `KRB5_CONFIG`), your signed-in account on Windows. It is not available in `serve`, `relay`, `fuzz` and `negative`; see [Kerberos (Negotiate)](requests-and-responses.md#kerberos-negotiate). `mcp` leaves it off, so an agent cannot use your ticket, until you start the server with `--allow-kerberos`; a request it sends then uses the ticket only for hosts on the agent's allowlist.

The authorization code, implicit and device code grants need a person in a browser, so `run`, `send` and `mcp` cannot get their first token. Pass one with `--oauth-token-env NAME` (an access token) or `--oauth-refresh-token-env NAME` (a refresh token that the run exchanges at the request's token URL, with its client ID and secret). They are used for every request with those grants that has no token yet, or whose stored token has expired or is refused. When the collection signs in to more than one provider (token URL and client ID), or those use a variable while a folder or request sets its own variables, a stored token is never replaced, so one provider does not get a token meant for another (the implicit grant takes only an access token) (for `mcp`, also by the agent's requests, with the tokens hidden from it like any credential), are kept in memory only and are never written to a workspace file. Client credentials and password grants fetch their own tokens as before. When a server answers `401` to a token, `run` and `send` renew it once and send the request again (a `POST`, `PATCH` or GraphQL request only when the `401` has a `WWW-Authenticate` header; a second `401` is reported as it is). If the provider refuses to renew, the request fails with a message that says the sign-in has ended and names the two flags.

### Other run flags

`--only "Folder/Name"` (name, id or path, repeatable), `--bail`, `--retry n` (send a request again, up to n more times, when it fails; see [Flaky requests](ci.md#flaky-requests)), `--strict` (see [Strict runs](ci.md#strict-runs)), `--delay ms`, `--timeout ms` (or `--timeout none` to wait for every request without its own timeout until the server answers; it is also a flag of `send`, `flow run`, `load` and `mcp`, and a request's own timeout wins except for `send`, where the flag does), `--env-file .env` (KEY=value lines, `--var` wins; also for `send`, `load` and `mcp`; its values count as secret for `--redact`), `--stream-timeout s` (time budget for each streaming (SSE) request, default 10 seconds) and `--insecure`, which is off unless you pass it. Every flag that takes a time accepts a bare number in its own unit (milliseconds for `--delay`, `--timeout` and `--max-p95`, seconds for `--stream-timeout`, `--every`, `load --duration` and `--ramp`, `fuzz --timeout` and `diff --timeout`) or a duration such as `500ms`, `10s` or `2m`.

## Flows

```bash
gostman flow list --workspace orders-api
gostman flow run Checkout --workspace orders-api --env CI --reporter junit:flow.xml
gostman flow run orders-api/flows/checkout.yaml --env CI --var-from-env API_TOKEN
gostman run orders-api --flow Checkout --env CI
```

`flow run` takes every flag of `run` except the ones that choose or repeat requests (`--folder`, `--data`, `--iterations`, `--row`, `--row-label`, `--parallel`, `--only`, `--tags`, `--exclude-tags`, `--bail`, `--delay` and `--retry`, which exit with status 2). `--workspace` names the workspace folder or export file; without it, the current folder is used, or the workspace that holds the flow file. `gostman run <workspace> --flow <name>` does the same. `flow list` prints each flow with its number of steps and id, and `--json` prints them as JSON.

The text report adds a `FLOW` line for every step that sends no request, and a request that failed but that the flow handled, by trying again or going to another step, is printed in yellow with the reason. The steps of a flow run by a **Run flow** step are indented under it. The exit status follows the outcome of the flow, see [Exit codes](#exit-codes); the JSON report adds a `flow` object with the outcome, its message and every step in order, with the steps of a nested flow under the step that ran it. See [Flows](flows.md) for the steps and the file format.

![gostman flow run executing the Check todos flow: a retried request, the steps of a loop, a failed check with the value that was found, and the reason the flow failed](../screenshots/term-flow.webp)

## gostman tui

**Install.** `gostman tui` is part of the command line, so you do not need the desktop app.

| Platform | Command |
| --- | --- |
| macOS, Linux (Homebrew) | `brew install kunalgoesbyken/tap/gostman-cli` |
| Windows (Scoop) | `scoop bucket add gostman https://github.com/kunalgoesbyken/scoop-gostman; scoop install gostman-cli` |
| macOS, Linux | `curl -fsSL https://gostman.com/install.sh \| sh` |
| Windows (PowerShell) | `irm https://gostman.com/install.ps1 \| iex` |

`gostman tui` opens a collection in the terminal. A tree of requests is on the left, with the selected request above and its response below on the right, and a second tab shows the Git state of the folder. It needs a terminal: with input or output redirected it exits 2.

![gostman tui with a tree of requests, the List todos request and its 200 OK response with 3 of 3 checks passed and coloured JSON](../screenshots/term-tui.webp)

While a request is in flight the response pane shows a four-frame spinner, and the status line of a new response flashes for two frames before it settles. Nothing redraws while the app is idle.

```bash
gostman tui ./my-collection
gostman tui ./shop-bruno --env Local
gostman tui export.json
```

The argument is a Gostman workspace folder, a Bruno or OpenCollection folder (the one with `opencollection.yml` or `bruno.json`) or an export file, and defaults to the current folder. In a Gostman workspace you can edit requests, and saving writes the YAML files of the workspace. A Bruno folder or an export file is read-only: you can browse and send its requests, but nothing is written to it. The Git tab shows "not a git repository" when the folder is not in a repository. Like an untrusted folder in the app, Git is read-only (status and diffs) until you start with `--trust`, because a repository can carry filters and hooks that run commands when you stage or commit.

`--env name` picks the starting environment (default: the first one), `--theme name` picks a colour theme, `--trust` allows the Git tab to stage, discard, commit and sync (git writes only), `--var` and `--var-from-env` set variables, and `--allow-protected` allows a protected environment. `--allow-files`, `--allow-aws-profiles`, `--secrets`, `--secrets-env-file`, `--oauth-token-env`, `--oauth-refresh-token-env` and the network flags `--cacert`, `--client-cert`, `--client-key`, `--client-cert-pass-env`, `--proxy`, `--noproxy`, `--resolve`, `-4` and `-6` work as for `run`; see [Flags for run and send](#flags-for-run-and-send). `--data`, `--iterations`, `--row`, `--row-label`, `--bail`, `--retry`, `--delay`, `--tags` and `--exclude-tags` shape the folder run started with `R` the way they do for `gostman run`. `--keep-responses` hands every response to the desktop app, as for `run` and `send`; without it nothing is kept.

A request that holds a `{{?name}}` placeholder asks for the value in a small box before it is sent (`esc` sends nothing, a secret-looking name is hidden as you type, and a name is asked once per session, an empty answer included). Secret manager values (`--secrets`) are read in the background when you switch environment with `E`, so the app keeps responding; `esc` cancels the lookup and the old environment stays. `f` on the Body tab filters the JSON body with a JSONPath, the same one `send --select` uses; it runs in the background, so the app keeps responding while the label says `working`, and clearing the filter or showing another response stops it, and a body over 2 MB is not filtered here (use `send --select`). An empty workspace shows how to add a request, and `ctrl+c` and `esc` ask before they drop unsaved edits.

Keys anywhere in the app:

| Key | Action |
| --- | --- |
| `ctrl+p` | Command palette: type to find any request, environment or action |
| `tab`, `shift+tab` | Move focus between the tree, the request and the response |
| `1`, `2` or `F1`, `F2` | Open the Collections tab or the Git tab (while the response pane has focus, `1` and `2` pick a response tab, so use `F1` and `F2`) |
| `enter` | Send the selected request |
| `esc` | Cancel a request that is being sent, or a secret manager lookup that is running |
| `E` | Switch to the next environment |
| `H` | History of this session's sends, newest first; `enter` opens a past response. It keeps as many sends as the desktop app's History setting (1,000 when the app has never run) and drops the oldest first, also when the kept bodies pass 128 MB |
| `V` | Variables of the environment; secrets are hidden until you press `r` |
| `T` | Next colour theme |
| `?` | Show the keys |
| `q` | Quit |

![The command palette of gostman tui finding the List todos request](../screenshots/term-tui-palette.webp)

In the tree:

| Key | Action |
| --- | --- |
| `/` | Filter the requests as you type, by name, method, URL or folder; `enter` keeps the filter, `esc` clears it |
| `R` | Run every request in the folder of the selected request, in order, with each result and failed check shown as it arrives; it uses the same runner as `gostman run`, so data files, iterations, `--bail`, `--retry` and scripts that choose the next request work; `esc` stops the run, `enter` opens a response |
| `y` | Copy the request as a curl command, with variables and auth filled in as they would be sent |
| `e` | Edit the selected request (Gostman workspaces only); `ctrl+e` opens the headers or body in `$EDITOR`, `ctrl+s` saves and only the fields you changed are written |
| `n` | New request in the folder of the selected row (Gostman workspaces only; also in an empty workspace) |
| `r` | Rename the selected request |
| `x` | Delete the selected request after you confirm with `y` |

![gostman tui after running the Todos folder: three requests passed](../screenshots/term-tui-run.webp)

In the response pane:

| Key | Action |
| --- | --- |
| `1`, `2`, `3` or `[`, `]` | Body, Headers and Summary tabs |
| `j`, `k`, `pgup`, `pgdn`, `g`, `G` | Scroll |
| `/`, then `n`, `N` | Search the tab and jump between matches |
| `f` | Filter a JSON body with a JSONPath, the same one `send --select` takes, such as `$.items[0].name`, `$.items[*].id` or `$..id` (a path that starts with `.` or `[` gets the leading `$` for you, in `send --select` too) |
| `c` | Copy the body |
| `s` | Save the body to a file in the current folder; an existing file is never overwritten |

Copying uses the system clipboard and also sends the text to the terminal (OSC 52), so it works over SSH in terminals that allow it. In the request pane, `{{variables}}` that resolve are coloured and the ones that do not are red.

The mouse works too: the wheel scrolls the pane under the pointer, and a click focuses a pane, selects a request or opens a tab. While the mouse is on, hold `shift` to select text.

Themes: `gostman` (default), `catppuccin-mocha`, `dracula`, `nord`, `gruvbox-dark`, `tokyo-night` and `mono`. Pick one with `--theme` or the `GOSTMAN_THEME` environment variable; with `NO_COLOR` set the app starts in `mono`. `T` cycles them, and the choice is not saved.

Keys in the Git tab:

| Key | Action |
| --- | --- |
| `j`, `k` | Move through the changed files |
| `space` | Stage or unstage the file |
| `a` | Stage all changes |
| `d` | Discard the changes of the file |
| `c` | Commit the staged changes |
| `f` | Fetch |
| `p` | Pull |
| `P` | Push |
| `b` | Show the branches |
| `r` | Refresh the list |

Without `--trust` the Git tab is read-only: the keys that write (`space`, `a`, `d`, `c`, `f`, `p`, `P`, switching or creating a branch) say so at once instead of opening a prompt.

![The Git tab of gostman tui with one changed request file and its URL change shown beside it](../screenshots/term-tui-git.webp)

## Scheduled runs

```bash
gostman run orders-api --env Staging --every 5m --notify-env SLACK_WEBHOOK
gostman flow run Checkout --workspace orders-api --every 1h --times 24 --reporter json:latest.json
gostman history orders-api
gostman history orders-api --target Checkout --json
```

`--every <duration>` makes `run` and `flow run` repeat on an interval of one second or more (`30s`, `5m`, `1h`) until you press Ctrl+C. Each run prints one line instead of the full report: the time, the number of the run, `PASS` or `FAIL`, and the counts. A `--reporter` with a file, such as `json:latest.json`, is written again after every run, so the file always holds the latest one; a reporter without a file prints its whole report each time. The next run starts when the interval has passed since the last one started, or at once when a run took longer. The collection is read again before every run, so edits to the files are picked up. `--times <n>` stops after n runs and `--until-fail` stops at the first run that fails.

The summary line says FAIL, and the saved run and the notification count as failed, whenever the run exits non-zero, including a run that `--strict` or `--min-coverage` turned into a failure. A run after the first that cannot start (for example when you removed the flow it runs) is saved and posted as failed too, with the reason, and the monitor goes on with the next one. The exit status is the worst of the runs: 3 when a request in any run got no response or a run could not start, else 1 when any run failed, else 0. Ctrl+C ends the loop, drops the run in progress and exits with that status, so a monitor that was stopped after passing runs exits 0. A monitor never waits without a limit: a request set to **No timeout** waits for `--timeout` (30 seconds without it) instead, so a server that never answers fails that run and the next run still starts, and `--timeout none` with `--every` exits 2. A timeout typed in a request still wins. Wrong flags exit 2 before anything is sent.

**History.** With `--every`, every run is saved to a history unless you pass `--no-record`; `--record` does the same for a single run. A run's file holds its time, target, counts, duration, and for each request its status, duration, error and the messages of failed checks. It holds no response bodies, query strings are cut from URLs in messages, and every value the run knew as a variable, a data file row, a sign-in token or something a script or extract rule stored is replaced with `{{name}}`. With `--redact`, a run that is also saved or posted hides every variable value in its report, not only the secret ones, because the history is cleaned the same way. If that cleaning cannot be set up, the run exits with an error and nothing is saved or sent. In a workspace folder the files are in `.gostman/runs/`, which keeps itself out of Git with a `.gitignore` of its own (`gostman init` and new workspaces also list it in the root `.gitignore`, where your own lines are kept); for an export file or a Bruno folder they are in a `Gostman/runs` folder of your user configuration directory. `--keep <n>` keeps the last n runs (default 200). `gostman history [workspace]` prints the latest runs, the pass rate and a table of every request with its runs, failures, p50 and p95 duration; `--target` limits it to one flow or `--folder`, `--limit n` to the last n runs, and `--json` prints the trend with the saved runs.

**Responses in the app.** `--keep-responses` (on `run`, `flow` and `send`) hands every response, with its status, headers, body, timing and the request that was sent, to the desktop app on the same machine, which lists it in History and in the response panel of the request, labelled with the command. They are written to the `responses/inbox` folder of the app's data folder (`%APPDATA%\Gostman` on Windows, `~/.local/share/Gostman` elsewhere), never to the workspace, and follow the app's limits from Preferences (by default the last 10 per request and bodies up to 2 MB). Each is kept as the command showed it: `send`, `run --redact` and `flow --redact` hide secret values and credential headers, `send --reveal` and plain `run` and `flow` keep the values they print. The app drops the scripts, OAuth sign-in, local commands and file reads of the requests that arrive this way. `gostman mcp` does this by default; see [Use from a coding agent](AGENTS.md). Without the flag, nothing is kept.

**Notifications.** `--notify <url>` posts a JSON summary when a run fails, and `--notify-env NAME` reads the address from an environment variable, which keeps it out of the shell history and the process list. The address is a secret: it is never printed, and an error about delivery does not repeat it. Slack incoming webhooks (`hooks.slack.com`), Microsoft Teams (`*.webhook.office.com`, and the Workflows addresses under `logic.azure.com`) and Discord webhooks get the message shape their service expects; any other address gets the plain JSON below. With `--every`, one message is sent when a run starts failing and one when it passes again, not one for every failing run; `--notify-on always` also sends passing runs. The post is made once, with a ten second limit, redirects are not followed, and the `--proxy` and certificate flags apply. A message that could not be delivered is a warning and does not change the exit status.

```json
{
  "event": "run.failed",
  "target": "orders-api",
  "kind": "run",
  "startedAt": "2026-11-02T04:13:40Z",
  "durationMs": 20,
  "passed": false,
  "requests": 2,
  "failedRequests": 1,
  "failedChecks": 1,
  "failures": [{ "request": "Flaky", "checks": ["is 200: expected response to have status 200 but got 500"] }]
}
```

`event` is `run.failed`, `run.passed` or `run.recovered`. A run that could not start has an `error` with the reason and no `failures`. For when to use this and when to use cron or a CI schedule, see [Scheduled runs and cron](ci.md#scheduled-runs-and-cron).

## Exit codes

`run`, `flow run` and `send` exit with:

| Code | Meaning |
| --- | --- |
| 0 | every request and check passed |
| 1 | a check, a script or an MCP tool call failed, a response stopped arriving before its body ended, the run was interrupted, the report or output could not be written, or `send --fail` got an error status |
| 2 | the command or the input is wrong |
| 3 | a request got no response: it could not be sent, or the connection failed or timed out before the server answered |

For a flow, 0 means it reached its end or an End step marked passed, and a failure the flow handled does not count; 1 also covers an End step marked failed and a flow stopped by its request limit, and 3 means the request that failed the flow got no response. A run with both kinds of failure exits 3. If the report or output cannot be written (a full disk, a folder that is not writable, a closed pipe), the command prints the error and exits 1, or keeps the higher code the run itself earned. Scripts that only test for a non-zero code keep working. `load`, `scan` and `lint` exit 1 when their threshold is reached and 2 on wrong input. `negative` and `fuzz` use the same codes: 1 when a finding reaches `--fail-on` or the run was interrupted, 2 for wrong input or when no request was selected, and 3 when a request got no response (not sent, connection failed). A run with both findings and requests that got no response exits 3, and the `passed` field of `--reporter json` is true only when the exit code is 0.



![gostman run exiting with 1: the failed check is listed under its request with the value that was found](../screenshots/term-run-failing.webp)

## Load testing

`gostman load` sends one request many times at once and reports throughput, latency percentiles (p50, p90, p95, p99), status codes and error samples. A request that times out is counted in the percentiles at the time it waited, so a latency threshold fails when many requests time out; other network errors are not in them, and `bytesReceived` counts every byte of every response. Only target systems you own or have permission to test.

```bash
gostman load orders-api --request "Orders/List" --concurrency 20 --duration 30s
gostman load --workspace orders-api --request "Orders/List" --concurrency 20 --duration 30s
gostman load --concurrency 50 --requests 5000 GET https://example.com/health
```

- `--concurrency n` (default 10, at most 500), `--duration 30s` (default 10s unless `--requests` is set; at most 10m) or `--requests n` (at most 1,000,000), `--rps n` to cap the rate and `--ramp 5s` to start workers gradually. With `--rps` and no `--ramp` or `--stages`, each request is timed from the moment its slot came up, not from the moment a worker was free, so a slow server shows up in the percentiles; the report says how many requests started late (`lateStarts`, `mostLateMs`).
- `--fail-status 400` counts that status and above as failed (default 500), and `--reporter json` prints the result as JSON instead of text.
- `--threshold 'p95<300'` and `--threshold 'errors<1%'` (repeatable) set k6-style pass or fail thresholds on `min`, `avg`, `med`, `p50`, `p90`, `p95`, `p99`, `max`, `errors`, `failed` and `rps`, with `<`, `<=`, `>` or `>=`; each result is printed and is in the JSON report as `checks`. See [Threshold expressions](runner-load-and-scan.md#threshold-expressions).
- `--stages 10s:5,30s:20,10s:0` changes the number of workers over time. Each pair is a duration and the number of workers to reach, moving in a straight line from the previous target (zero at the start). It replaces `--concurrency`, `--duration` and `--ramp`, which are refused with it.
- `--max-p95 500ms` and `--max-error-rate 1%` are shorthand for `--threshold p95<=500ms` and `--threshold errors<=1%`; the command exits 1 when a threshold is breached. Exit 1 also follows an interrupt and a run in which no request succeeded; 2 means bad input.
- Dynamic variables such as `{{$guid}}` are generated again for every request. Pre-request scripts and checks are not part of a load test, and cookies are not shared between workers.
- Load testing is not available in the web version, so the hosted proxy cannot be used to generate load.
- [Network conditions](secrets-and-network.md#simulating-a-slow-or-flaky-network) saved on the request or its folders are ignored, so the numbers describe the target and not the simulation.

## Secret scanner

`gostman scan <workspace | export.json>` looks for credentials typed into requests, environments, scripts and saved examples: well-known token formats (AWS, GitHub, Slack, Stripe, Google, private keys, JWTs), random-looking values in fields named like a credential, tokens in notes, descriptions, extraction rules, checks, Socket.IO auth and flow variables, literal passwords or tokens in auth settings, and the password in a URL with credentials (`https://user:password@host`), in a request address, a proxy address and in a variable value such as a database connection string (`postgres://app:secret@db.internal/app`, `mongodb+srv://...`). Values written as `{{variables}}` and placeholders are ignored.

```bash
gostman scan orders-api --fail-on high
```

- Findings are listed high before medium, then by location. Each shows at most the first four characters of a value, never the value, plus a short fingerprint that stays the same between runs.
- `--reporter text|json`, `--fail-on high|medium|none` (default `medium`; exit 1 when a finding is at or above it) and `--skip-examples`.
- When the target is a file that has to be imported first (an export from another tool, for example), a remote `$ref` is fetched only from public addresses: local and private addresses are refused. `import` does the same.
- It is a heuristic. It can miss a token glued to other characters, a human-chosen password that does not look random, and files outside the collection such as `.env`. A clean scan is not proof that nothing is exposed.
- The desktop and web apps have a **Scan for secrets** command, the Share tab warns before you create a link or file when something is found, and the Export tab shows a notice.

![gostman scan reporting that it scanned three requests, one folder and two environments and found nothing](../screenshots/term-scan.webp)

## Negative tests

`gostman negative <workspace | export.json>` sends altered copies of the saved HTTP requests and reports answers that look wrong. It is a basic checker that catches common mistakes, not a penetration testing tool, and it does not replace one.

```bash
gostman negative orders-api --env Staging --allow-host staging.example.com --rate 2
```

For each request it sends:

- no credentials, and invalid credentials, when the request or one of its folders uses auth or the request has an Authorization header;
- for a JSON body: truncated JSON, each top-level field removed, each field with the wrong type, numbers set to 0, -1, 2147483648 and 1e308, text fields that are empty or 10000 characters long, and a body of 1 MB;
- SQL injection, script, path traversal, header injection and expression strings in each text field of a JSON body and in each query parameter.

Findings: `accepted` (a 2xx or 3xx where a rejection was expected; high for credentials, medium for wrong types, malformed and oversized bodies, low for a removed field, which may be optional), `server-error` (5xx), `timeout` (no answer before the request's timeout, medium), `stack-trace` and `sql-error` (the body shows one), and `reflected` (an injected string comes back unchanged). Findings are hints to review, and an API can accept an input on purpose.

Requests are sent for real, so run it against a test or staging environment. Only `localhost` and loopback addresses and the hosts named with `--allow-host` (repeatable; a host name, an IP address, a CIDR range such as `10.0.0.0/24` or a pattern such as `*.staging.example.com`) are contacted; a request to any other host gets no response and is counted as not sent, also when the host comes from a collection variable. The report says why requests were not sent: an undefined variable such as `{{baseUrl}}`, a host that is not allowed (name it with `--allow-host`), or the connection error, and a run in which no request had anything to alter says so. The default rate is 5 requests a second (`--rate`), also for requests that were not sent, and a run stops after 300 requests (`--max-requests`), sent or not. `--only` and `--folder` limit it to some requests. The app has the same checks in **Negative tests**; see [Negative tests](runner-load-and-scan.md#negative-tests). Agent sessions (`gostman mcp`) have no tool for it. `--reporter json` prints the findings as JSON. The command exits 1 when a finding has the severity of `--fail-on` (`low`, `medium` by default, `high` or `none`) or higher, 3 when a request got no response (see [Exit codes](#exit-codes)), 2 for wrong input or when no request was selected, 0 otherwise. Variants are built from the saved requests, so requests created from an OpenAPI spec are covered through their saved bodies and parameters.

## Fuzzing from an OpenAPI spec

```bash
gostman fuzz openapi.yaml --base-url http://localhost:8080 --seed 7 --max 300
```

`gostman fuzz <spec file | address>` reads an OpenAPI 3.x or Swagger 2.0 document and builds inputs from its schemas for every operation: one valid input, boundary values (the minimum and maximum, lengths and item counts at their limits, empty and very long text, 32-bit and 64-bit integer limits) and invalid ones (a wrong type, `null`, a value outside an enum, a malformed `date-time`, `email` or `uuid`, a number past a limit, a missing required parameter or property, an unexpected property when `additionalProperties` is false). Path, query and header parameters and JSON request bodies are covered; other body types are not.

Each input is sent to `--base-url` (default: the first server in the document). Findings: `server-error` (a 5xx, high), `timeout` (no answer within `--timeout`, default 10 seconds, medium) and `contract` (the answer breaks the response schemas or documented status codes of the document, medium). The same `--seed` (default 1) gives the same requests, so a finding can be reproduced; `--per-operation` (default 25) bounds the inputs for each operation and `--max` (default 200) the whole run. `--only "GET /pets/{id}"` limits the run to operations (repeatable). Variables the document's security schemes need, such as `{{token}}`, come from `--var` and `--var-from-env`; their values are masked in the output.

Like [Negative tests](#negative-tests), requests are sent for real, only `localhost` and the hosts named with `--allow-host` (the same names, ranges and patterns) are contacted, the rate is 5 requests a second (`--rate`), `--reporter json` prints JSON and `--fail-on` (`low`, `medium` by default, `high` or `none`) sets the severity that exits 1. It exits 3 when a request got no response, so a run against a server that is down or a host that is not allowed no longer passes, and 2 when the document has no operation or `--only` matched none; see [Exit codes](#exit-codes). Agent sessions have no tool for it.

## Linting an OpenAPI spec

`gostman lint <file | address>` checks an OpenAPI 3.x or Swagger 2.0 document (JSON or YAML) against 23 built-in rules: missing operation ids or descriptions, undeclared path parameters, missing error responses, undefined security schemes, broken `$ref`s and similar.

A spec on disk can pull in other files with `$ref`, but only files inside the current folder, or inside the spec's own folder when the spec is outside the current folder; a `$ref` to a file anywhere else is refused. This holds for every command that reads a spec file: `lint`, `diff`, `fuzz`, `mock --openapi` and `run --contract`. In the desktop app the limit is the spec's own folder.

```bash
gostman lint openapi.yaml --reporter junit --fail-on warning
```

- `--reporter text|json|junit`, `--fail-on error|warning|none` (default `error`).
- `--config file` or a `.gostman/lint.yaml` in the current folder turns rules off or changes their severity under `rules:`.
- The spec viewer has a **Lint** tab in the desktop and web apps.

## Comparing two OpenAPI specs

`gostman diff <old> <new>` compares two OpenAPI 3.x or Swagger 2.0 documents, each a file or an `http(s)` address, and lists the changes as breaking, non-breaking or informational.

```bash
gostman diff openapi-v1.yaml openapi-v2.yaml --fail-on breaking
git show main:openapi.yaml > old.yaml && gostman diff old.yaml openapi.yaml --json
```

- Breaking: a removed path or operation, a removed 2xx response, a new required parameter, request body or request property, a parameter or property whose type changed or whose limits or enum values narrowed for requests, a response property that was removed or is no longer always present, a content type that is no longer accepted or returned, a removed or changed security scheme, and authentication that is now required or has changed.
- Non-breaking: an added operation, an optional parameter or property, a looser limit, a removed optional request property.
- Informational: a new version number or server address, a deprecated operation, an added response or security scheme.
- Very large, deeply nested or heavily linked specs are compared within a work limit. When it is reached the report says it is incomplete, and `--fail-on breaking` and `--fail-on any` exit 1 whatever was found. `--timeout` (default 1 minute) stops a slow comparison with an error.
- Only local `#/...` references are followed. `--json` prints the report as JSON, `--fail-on breaking|any|none` (default `none`) sets when the exit status is 1. The spec viewer's sync dialog and the **Compare API specs** command show the same list in the apps.

## Generated documentation

`gostman docs` writes one self-contained HTML page. Descriptions on requests, folders and collections are rendered as Markdown (headings, lists, code, tables, links to http, https and mailto; raw HTML is always escaped). `--playground` adds a **Try it** panel to each request that sends it from the reader's own browser; secrets are left empty for the reader, and the API must allow cross-origin calls from the page.

`--logo logo.svg` shows an image (png, jpg, gif, webp or svg, up to 300 KB) above the title, embedded in the page. `--accent "#0b6bcb"` sets the colour of links and focus rings. The page title comes from `--title`.

`--versions v1.0,v1.1` builds the docs of a workspace that lives in a Git repository once per tag, branch or commit, and `--all-tags` does it for every tag, oldest first. The workspace is read with `git archive`, so your working tree and index are not touched, and the folder you name is looked up inside the repository the same way it is on disk. `--output` is then a folder:

```bash
gostman docs ./orders-api --all-tags --output site/docs --title "Orders API" --logo logo.svg --accent "#0b6bcb"
```

It writes `site/docs/<version>/index.html` for each version, a **Version** switcher with links to the other versions at the top of every page, and `site/docs/index.html`, which opens the last version listed. Names with characters other than letters, digits, dots, underscores and dashes are written with a dash in their place. The result is plain static files for any web host.

## Local relay for the web app

`gostman relay` runs the web app's relay on your computer, so the web app reaches `localhost` and private addresses and its requests go nowhere but to the hosts you call.

```bash
gostman relay --port 4030
```

It prints its address, such as `http://127.0.0.1:4030`. In the web app, open **Preferences**, **Privacy**, choose **Local relay on this computer**, enter that address and press **Test**. Every request, OpenAPI or import fetch and OAuth 2.0 token request then goes through it; WebSocket connections and AI providers are still called straight from the browser. The browser may ask whether the page may reach apps on this device; allow it. Press Ctrl+C to stop the relay.

- `--port n` picks the port. Without it a free port is chosen each time, so pass `--port` to keep the same address in the web app.
- It listens on `127.0.0.1` only and refuses requests addressed to any other host name, so other machines and DNS rebinding cannot reach it.
- Only the Gostman web app (`https://gostman.com`), pages served from `localhost` or `127.0.0.1`, and programs on your computer that send no `Origin` header may use it. A browser page from any other site gets no CORS permission and a 403, so it is not an open proxy for websites you visit. `--origin https://gostman.example.com` (repeatable) allows a copy of the web app served from another address.
- Requests get the desktop app's limits rather than the hosted relay's: private and loopback addresses are allowed and responses are read up to 50 MB. It never reads files and never starts local MCP commands.
- Behind a corporate proxy, a private certificate authority or a server that asks for a client certificate, start it with the same network flags as `run`: `--cacert`, `--client-cert` with `--client-key`, `--client-cert-pass-env`, `--proxy` and `--noproxy`. They apply to every request, gRPC call and OAuth 2.0 token request the web app sends through the relay. Without `--proxy`, `HTTPS_PROXY`, `HTTP_PROXY` and `NO_PROXY` are used.
- Anything allowed to use it can send requests from your computer, so stop it when you are done, and do not add origins you do not control.

## Self-hosted web app

`gostman serve` serves a built copy of the web app and its `/api/proxy` endpoint, so a team can use the web version from its own address.

```bash
gostman serve --dir gostman-gui/frontend/dist-web --addr 0.0.0.0:8080
```

- `--dir path` is the folder `npm run build:web` wrote. It is required.
- `--addr host:port` is where it listens (default `127.0.0.1:8080`).
- `--host name` is a name people reach the server by, such as `api-client.example.com`; repeat it for each name. `localhost` and IP addresses always work. A request for any other name is refused with 421, which stops a website from pointing its own domain at your server (DNS rebinding) to use its proxy.
- `--allow-private` lets the proxy reach `localhost` and private network addresses. Without it the proxy follows the hosted rules: those addresses are refused and responses are cut at 3 MB. Anyone who can open the page can then use the server to reach your network, so use it only behind authentication, a VPN or a firewall.

[Self-hosting the web app](self-hosting.md) covers the prebuilt Docker image `ghcr.io/kunalgoesbyken/gostman-web`, HTTPS, Vercel and updates. To send requests from your own computer instead, use [`gostman relay`](#local-relay-for-the-web-app).

## Import and export

```bash
gostman import postman_collection.json --out orders-api
gostman import insomnia.yaml --format insomnia --out orders-api
gostman import traffic.har --skip-static --out orders-api
curl -s https://example.com/openapi.json | gostman import - --out api
pbpaste | gostman import - --format curl --out api
gostman export orders-api --format postman --out orders.postman_collection.json
gostman export orders-api --format bruno --out orders-bruno
gostman export orders-api --format curl --out requests.sh
```

- `import <file | folder | -> --out <folder>` creates a workspace from a Postman, Insomnia, Bruno, Hoppscotch, Thunder Client, HTTPie, HAR, WSDL, OpenAPI/Swagger, RAML, API Blueprint, Gostman export, `.http` or Hurl file, a script of curl commands (`.sh` and `.curl` files in a folder too; a `.sh` file with no curl command is left out without a message), or a folder such as a Bruno collection or the YAML folder of a Postman v3 collection (see [Postman v3 folders](coming-from-postman.md#postman-v3-folders)). A source of `-` reads standard input: `curl -s https://example.com/openapi.json | gostman import - --out api` or `pbpaste | gostman import - --format curl --out api`. In a terminal `import -` stops and asks for piped input, and the content has the same size limit as a file. `--format auto|insomnia|har|wsdl|bruno|postman|openapi|gostman|http|hoppscotch|thunder|httpie|hurl|raml|blueprint|curl` (default `auto`, detected from the content; `gostman` is an export file from the desktop or web app). A file on standard input has no name, so auto detection reads only the content: Hurl files are recognised by their `.hurl` extension, so give them with `--format hurl` (without it, Gostman warns when the text looks like Hurl). `--skip-static` leaves images, fonts, styles and scripts out of a HAR file; `export` does not take it. It prints what was imported, with warnings and skipped items on stderr.
- Imports add data only. Scripts and OAuth settings are kept and reported; tokens, cookie values and secret manager references are never carried over. The values of variables marked secret, such as Postman `secret` variables, are not written to the workspace; they stay marked secret, and `import` lists the ones that had a value so you can set them in the desktop app (kept in the system keychain) or pass them with `--var`, `--var-from-env` or `--env-file`. Secret globals become collection variables in `gostman.yaml` that keep their secret mark and have no value, which has no keychain, so pass those with the same flags, or move them to an environment in the desktop app and mark them secret there. `--out` must be a new or empty folder, so `import` cannot add to a workspace that `init` created; import into a new folder, or add requests from a coding agent with the `import_requests` tool. The files are created readable by you only.
- `export <workspace> --format <format> --out <path>` writes `postman` (Collection v2.1 with the collection variables, see [Back to Postman](coming-from-postman.md#back-to-postman)), `bruno` (always a folder of `.bru` files), `openapi` (JSON) or `openapi-yaml`, `curl` (a shell script that lists the environment variables to set at the top), `har`, `http` (`.http` files for VS Code REST Client and JetBrains HTTP Client) or `hurl`. `--out` is a file, or a folder for `bruno` and when the export has several files.
- Passwords, tokens and secret-named headers or variables become `{{NAME}}` placeholders named after the field, such as `{{TOKEN}}` or `{{X_API_KEY}}`; the user name of a Basic, Digest or NTLM sign-in becomes `{{USERNAME}}` too when the password is empty (the user name is then the key) or the user name starts like a known token (`sk_live_`, `ghp_`), and otherwise stays readable; the same value used by several requests gets one placeholder, and they re-import as empty variables. A value that already uses a variable, such as `Bearer {{API_TOKEN}}`, is kept as written. The password of an address with credentials (`https://user:password@host`), the text of secret-named elements in an XML or SOAP body and the secret-named headers and JSON members of saved example responses are replaced too. `--include-secrets` writes the literal values instead and prints a warning; `import` does not take it. In a JSON body, a member called just `key` becomes a placeholder only when its value looks like a credential (such as `sk_live_...`, a JWT or a long random string) or a secret-named member sits next to it or around it; `{"key": "page-1"}` stays as written.

## Docker and CI

```bash
docker run --rm -v "$PWD:/workspace" -e API_TOKEN ghcr.io/kunalgoesbyken/gostman run api --var-from-env API_TOKEN
```

New releases publish `ghcr.io/kunalgoesbyken/gostman` for `linux/amd64` and `linux/arm64`, tagged with the version and `latest`. The image is distroless, static and runs as a non-root user. `docker build -t gostman .` builds the same image from the repository. In GitHub Actions:

```yaml
- uses: kunalgoesbyken/gostman@main
  with:
    collection: api
    reporter: junit
    output: report.xml
```

[CI recipes](ci.md) has exit codes, reports, secrets, and GitLab CI, Jenkins and plain GitHub Actions recipes.
