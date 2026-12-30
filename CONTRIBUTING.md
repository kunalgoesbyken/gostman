# Contributing to Gostman

## Taking an issue

1. Pick an open issue labelled [`help wanted`](https://github.com/kunalgoesbyken/gostman/labels/help%20wanted).
2. Comment `/take` and a sentence or two on how you would do it. For your first contribution a maintainer reads your plan and assigns you. After your first merged pull request, `/take` assigns you at once.
3. Open the pull request with `Closes #123` in it. A draft is fine.

The limits, so that everyone finds something to work on:

- Two issues at a time, and four after three merged pull requests. An issue stops counting once your pull request for it is open.
- Three open pull requests at a time.
- After a week without news you get a reminder. If there is no reply or pull request for three more days, the issue becomes free again.

Comment `/drop` to give an issue back. On an issue labelled `shared`, such as a translation, several people work at once: say which part or language you take, and write `Part of #123` instead of `Closes #123`.

Want to change something that has no issue yet? Open one first and say what you plan to do.

## What a good pull request looks like

- It solves one issue and changes nothing else.
- You ran the change yourself and say under "How I checked it" what you ran and what you saw. For a visible change, add a screenshot.
- You can explain every line in your own words when a reviewer asks.

Use any tools you like, AI included. The rules above stay the same: you read, understood and ran what you send. A pull request that was clearly never run, does not match its issue or answers review questions with pasted output is closed without a full review. Please do not let a bot claim issues or open pull requests for you.

## Development

Requirements: Go 1.26 or newer, Node.js 22 or newer, and the [Wails CLI](https://wails.io/docs/gettingstarted/installation) v2.17.

```bash
git clone https://github.com/kunalgoesbyken/gostman.git
cd gostman
```

Desktop app with hot reload:

```bash
cd gostman-gui
wails dev
```

Web app (two terminals):

```bash
go run ./cmd/gostman relay --port 8787   # request relay on :8787, from the repository root
```

```bash
cd gostman-gui/frontend
npm install
npm run dev:web               # http://localhost:5173
```

Production builds:

```bash
cd gostman-gui && wails build                 # desktop binary in build/bin
cd gostman-gui/frontend && npm run build:web  # static site in dist-web
```

The checks are the steps of the jobs in [`.github/workflows/ci.yml`](.github/workflows/ci.yml); run the ones that cover the code you changed. The usual ones:

```bash
go build ./... && go vet ./... && gofmt -l .                                  # repository root
go generate ./locales ./workspace && git diff --exit-code -- locales workspace/request_defaults.json
cd gostman-gui && go build -tags webkit2_41 ./... && go vet -tags webkit2_41 ./...
cd gostman-gui/frontend && npm run lint && npm run i18n:check && npm run catalog:check && npm run build && npm run build:web
cd gostman-gui/frontend && npm run build:cli                                  # then check runner/sandbox/bundle.js has no change
```

CI also checks that both `go.mod` files are tidy, that the Wails bindings match the bound methods (`go run .github/scripts/wailsbindings.go gostman-gui gostman-gui/frontend/wailsjs/go`), that `vercel.json` and `siteheaders/rules.json` agree, that the Go and Node versions of the Dockerfiles and the workflows agree, that the web image builds, that the VS Code extension packages, and that the repository holds no test files and `api/` holds only the Vercel functions.

## Tests and pull requests

The repository keeps no test files, tracked or not. Write the tests you run in a scratch folder or module outside the checkout (a Go module with `replace github.com/kunalgoesbyken/gostman => <path to your checkout>` works), and describe in the pull request what you ran and what it showed. A test file added to a pull request is dropped when it is merged.

Only `main` is deployed to Vercel, so a pull request gets no preview. If the Vercel bot still asks for authorization on yours, you can ignore it.

## Contributor License Agreement

Every contributor signs the [CLA](CLA.md) once. After you open your first pull request, post a new comment on it containing only the sentence `I have read the CLA Document and I hereby sign the CLA`, and the maintainer re-runs the check with `recheck` if it does not turn green. You keep the copyright in your work.

## Translations

Interface text lives in `locales/en/` and is translated in `locales/<language>/`. Do not hard-code English in components: add it to the text module and its JSON file. Run `npm run i18n:check` in `gostman-gui/frontend` after editing any file in `locales/`, and `go generate ./locales` after changing a Go message. To request a language or report a translation, use [issue #15](https://github.com/kunalgoesbyken/gostman/issues/15). [docs/translating.md](docs/translating.md) has the details.

## Layout

| Path | Contents |
| --- | --- |
| `agent/`, `mcp/`, `skills/` | What a coding agent may do through the MCP server (capabilities, approvals, changes, activity), the MCP server itself, and the agent skill files. |
| `ai/` | The clients of the AI providers behind the assistant. |
| `api/` | Vercel serverless functions only: `proxy.go` and `stars.js`. Every file in this folder is deployed as a function, so nothing else may live here; CI checks the list. |
| `atomicfile/`, `childproc/`, `datafile/`, `jsonvalue/`, `wait/`, `yamlvalue/` | Small helpers: atomic file writes, child processes, rows from data files, JSON values and pointers, waiting, YAML decoding. |
| `awscreds/`, `kerberos/`, `secrets/` | Credential sources: AWS credentials, Kerberos sign-in and the secret managers. |
| `benchmarks/` | Benchmark scripts and their results. |
| `capture/` | The forwarding capture: flows, edits and HAR. |
| `cmd/gostman/` | The `gostman` command line, which also hosts the web backend (`gostman relay`, `gostman serve`). |
| `deeplink/`, `versioncheck/` | The `gostman://` links, and the release layout and update notices. |
| `engine/` | Package that prepares and sends requests. Shared by the desktop app, the command line and the web backend, so all behave the same. |
| `fuzz/`, `loadtest/`, `monitor/`, `scan/` | Fuzz cases from an OpenAPI spec, load tests, monitor runs and their comparison, and the secret scan of a collection. |
| `gitutil/` | Git and GitHub helpers for collections. |
| `har/` | The HAR file types shared by the capture and the HAR export. |
| `importer/` | Import and export of Postman, Insomnia, Bruno, OpenAPI, HAR, curl and the other formats. |
| `loader/` | Loads a collection of any supported format for the runner. |
| `locales/` | The message codes of Go messages and the English interface text (`locales/en/`). |
| `loopback/` | The localhost-only listener shared by the relay, the mock server and the capture. |
| `mcpclient/` | The MCP client used to test MCP servers. |
| `mock/` | The mock server. |
| `openapi/` | Reads OpenAPI specs; `lint/` and `diff/` check and compare them. |
| `pac/` | Proxy auto-config scripts. |
| `redact/` | The redaction of secrets, used by the engine, the runner, the reporters and the MCP server. |
| `responses/` | The store of saved response examples. |
| `rpc/` | Package for gRPC: reflection, `.proto` compilation and calls. |
| `runner/` | The send pipeline in Go for the command line, running the app's script code in an embedded JavaScript engine. |
| `siteheaders/` | The response headers of the web app, the one source for `vercel.json` and `gostman serve`. |
| `tui/` | The terminal interface. |
| `webapi/` | The web backend: the `/api/proxy` endpoints and the hosted rate limit. `api/proxy.go` serves it on Vercel; `gostman serve` and `gostman relay` serve it too. |
| `workspace/` | A collection as YAML files in a folder. `request_defaults.json` holds the defaults of a new request. It is generated from `DefaultRequest` and the struct tags (`go generate ./workspace`) and the interface imports it. |
| `gostman-gui/` | Wails desktop application: `main.go` and `app.go` wire the services, packaging assets in `build/`. |
| `gostman-gui/internal/` | The desktop services, one package per topic. Each struct in the `bound` list of `newApp` (`gostman-gui/app.go`) is a Wails binding, and CI checks the generated `wailsjs/go` against that list. `core` holds the shared window context, in-flight requests and notices. |
| `gostman-gui/frontend/` | React interface used by both targets. `src/App.jsx` is the desktop entry, `src/WebApp.jsx` the web entry. |
| `gostman-gui/frontend/src/lib/` | Interface logic without JSX, one folder per domain: `request`, `response`, `tree` (collection tree, sidebar, search, trash), `run` (send pipeline, runner, load and negative tests), `data` (import, export, share, scan and lint clients), `specs`, `variables`, `auth`, `secrets`, `json`, `storage`, `shell` (dialogs, windows, shortcuts, platform), `features`, `appearance`, `tabs`, `mcp`, `graphql`, `grpc`, `capture`, `codegen`, `git`, `mock`, `flows`, `monitors`, `realtime`, `ai`, `scripting`, `backend`, `i18n` and `docs`. A `*Text.js` module sits in the folder of the code that uses it. The files left at the top are shared on purpose, for example small helpers (`utils`, `dataUtils`, `base64`, `byteSize`, `constants`, `idle`, `webAddress`, `shownUrl`, `markdown`, `motion`), app-wide modules (`appText`, `appStoreText`, `dataText`, `sizeText`, `workspaceActions`) and the files the site build reads (`siteLinks`, `firstVisit`, `routePrefetch`, `pwa`, `about`, `docs`). |
| `gostman-gui/frontend/src/components/` | React components in the same domain folders (`request`, `response`, `sidebar`, `shell`, `tools`, `variables`, `data`, `auth`, `mock`, `git`, ...), plus `ui/` for primitives, `landing/` and `docs/` for the site. `Workspace` and the page components (`LandingPage`, `GuidePage`) stay at the top. A new file goes in the folder of its domain, not at the top. |
| `.github/` | The CI and release workflows and the scripts they run (`.github/scripts/`). |
| `docs/`, `examples/`, `editors/`, `packaging/`, `scripts/` | The documentation, the example collections, the VS Code extension, the package manager files and release asset list, and the install scripts. |

`git blame` shows the commit that moved the frontend files into folders for every moved line. Run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once per clone to skip the commits listed in that file; GitHub already does.

## Releasing

Releases are automatic. Change `info.productVersion` in `gostman-gui/wails.json` and push to `main`. If no release exists for that version, the workflow builds the installers on Windows, macOS and Linux and publishes them as `v<version>`. The release waits for the CI run of the same commit and publishes nothing when that run fails. Start the workflow by hand from the Actions tab to skip the wait; a manual run from a branch other than `main` builds everything and publishes nothing.

The release is uploaded as a draft, checked against the files named in `packaging/release-assets.txt` and published only when they are all there, so a published release is a complete one. A version needs a `## [x.y.z]` section in `CHANGELOG.md`: without it the run stops in its first job. If a run stops after the draft was created, push again: the next run reuses the draft. A release published without `SHA256SUMS.sig` (by an older workflow) is finished by the next run of the same commit.
