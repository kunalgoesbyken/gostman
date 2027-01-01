<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="screenshots/logo-dark.png">
    <img src="screenshots/logo-light.png" alt="Gostman" width="96" height="96">
  </picture>
  <h1>Gostman</h1>
  <p><strong>The parts of Postman and Bruno you pay for, free.</strong><br>
  An open source API client for your desktop, browser and terminal. No account, no paid tier.</p>

  [![CI](https://github.com/kunalgoesbyken/gostman/actions/workflows/ci.yml/badge.svg)](https://github.com/kunalgoesbyken/gostman/actions/workflows/ci.yml)
  [![Release](https://img.shields.io/github/v/release/kunalgoesbyken/gostman)](https://github.com/kunalgoesbyken/gostman/releases/latest)
  [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
  [![Sponsor](https://img.shields.io/github/sponsors/kunalgoesbyken)](https://github.com/sponsors/kunalgoesbyken)
  [![kunalgoesbyken/gostman MCP server](https://glama.ai/mcp/servers/kunalgoesbyken/gostman/badges/score.svg)](https://glama.ai/mcp/servers/kunalgoesbyken/gostman)

  <p>
    <a href="https://gostman.com/web"><strong>Open the web app</strong></a> ·
    <a href="#install">Download</a> ·
    <a href="https://gostman.com/docs">Docs</a> ·
    <a href="https://gostman.com/tools">Free API tools</a> ·
    <a href="docs/tutorial-first-collection.md">Tutorial</a>
  </p>
</div>

![Importing a Postman collection into Gostman, adding a CSV with 10 rows and running every row: 20 of 20 requests passed](screenshots/run-csv.webp)

Import your Postman collection, add a CSV, and run every row. In the Postman and Bruno apps that needs a paid plan. In Gostman it is in the free download, and so is everything else. [Try it in your browser](https://gostman.com/web), with nothing to install.

| In the app | Gostman | Postman | Bruno |
| --- | --- | --- | --- |
| Run a collection from a CSV or JSON file | **Free** | [Paid plans](https://learning.postman.com/docs/collections/running-collections/working-with-data-files/) | [Pro](https://docs.usebruno.com/testing/automate-test/data-driven-testing.md) |
| Secrets from HashiCorp Vault or AWS | **Free** | [Enterprise and an add-on](https://learning.postman.com/docs/sending-requests/postman-vault/postman-vault-integrations/) | [Ultimate](https://www.usebruno.com/pricing) |
| Download a test report | **Free** | [Paid plans](https://www.postman.com/pricing/) | [Ultimate](https://www.usebruno.com/pricing) |
| Push to Git | **Free** | Free | [Pro](https://www.usebruno.com/pricing) |

Checked on 1 January 2027. Plans change, so follow the links before you decide. [What is free in Gostman](docs/free-features.md) has the full list. Secret managers and Git are in the desktop app; the other two rows also work in the browser.

## Why Gostman

- **Nothing to sign in to.** Collections are plain YAML in a folder you can commit. The desktop app and the browser version work without an account.
- **No telemetry.** No analytics or crash reporting in the apps or the command line; they contact only the hosts you send to and the services you set up. [What Gostman connects to](docs/getting-started.md#what-gostman-connects-to) lists every network call.
- **One binary for CI.** The command line has no Node.js to install, and the same collection runs in the app, in a terminal and in CI.
- **MIT licensed.** There is no paid tier and no licence key, and the published code stays free to use, change and fork whatever happens to the project.

Gostman has no accounts, so it has no hosted collaboration, SSO or cloud monitors. Moving over? See [Coming from Postman](docs/coming-from-postman.md), [Bruno](docs/coming-from-bruno.md) or [Insomnia](docs/coming-from-insomnia.md).

## One collection, four ways to use it

Send it from the app, browse it in the terminal with `gostman tui`, check it on every pull request with `gostman run`, and let a coding agent call it through `gostman mcp` without seeing your secrets.

<table>
  <tr>
    <th align="center"><code>gostman run</code> in the terminal or CI</th>
    <th align="center"><code>gostman tui</code>, a terminal interface</th>
  </tr>
  <tr>
    <td><img src="screenshots/term-run.webp" alt="gostman run printing a PASS line for each request and a summary of requests, checks and duration"></td>
    <td><img src="screenshots/term-tui.webp" alt="gostman tui with a tree of requests, a request and its 200 OK response with checks passed"></td>
  </tr>
</table>

## Quick start

- **Browser:** open [gostman.com/web](https://gostman.com/web), paste a URL and press Send. Requests go through a hosted proxy; run [`gostman relay`](#web-version) to use your own.
- **Desktop:** download the installer from [Install](#install) and open it.
- **Command line:**

```bash
go install github.com/kunalgoesbyken/gostman/cmd/gostman@latest
gostman send GET https://example.com -H 'Accept: text/html'
gostman run path/to/collection
gostman tui path/to/collection
```

**Terminal UI only.** `gostman tui` is part of the command line, so you can skip the desktop app. Install the command line, then run `gostman tui` in a folder with a collection. See [`gostman tui`](docs/cli.md#gostman-tui) for the keys and flags.

```bash
brew install kunalgoesbyken/tap/gostman-cli
```

On Windows, in PowerShell:

```powershell
scoop bucket add gostman https://github.com/kunalgoesbyken/scoop-gostman; scoop install gostman-cli
```

The [`examples`](examples) folder holds collections that call public test APIs, so they run as soon as you clone the repository:

```bash
git clone https://github.com/kunalgoesbyken/gostman && cd gostman
gostman run examples/todo-api --env Public
```

```
PASS  GET      Todos/List todos  200 OK  99 ms  3/3 checks
PASS  GET      Todos/Get one todo  200 OK  13 ms  3/3 checks
PASS  POST     Todos/Create a todo  201 Created  286 ms  3/3 checks

Requests  3 passed
Checks    9 passed
Duration  412ms
```

Open the same folder in the desktop app with **Open folder** to see the requests, the checks and the variable passed from one request to the next.

## Features

| | |
| --- | --- |
| **Protocols** | REST, GraphQL (schema browser), gRPC (reflection or `.proto`), WebSocket, Socket.IO, MQTT, SignalR, GraphQL subscriptions, Server-Sent Events, SOAP, MCP servers, and raw TCP, UDP and NATS (desktop) |
| **Auth** | Basic, Bearer, API key, OAuth 2.0 (PKCE, automatic renewal), OAuth 1, Digest, AWS SigV4, NTLM, Akamai EdgeGrid, JWT Bearer, Atlassian ASAP, Hawk |
| **Workflow** | Nested folders, environments and variables, extraction rules to chain requests, a cookie jar, history, side-by-side compare of earlier responses, a command palette |
| **Checks** | Assertions, pre-request and post-response scripts with `test()` and `expect()` in a sandbox, snapshot checks, and a runner with CSV, JSON or XLSX data files, parallel runs and HTML, JUnit and JSON reports |
| **Terminal** | `gostman tui` browses, edits and sends requests, runs a whole folder with checks, has a command palette, response search, copy as curl, themes and mouse support, and stages and commits changes; `gostman run --every` repeats a run, keeps a history and posts to a webhook when it starts failing |
| **Testing from a spec** | `negative` sends altered copies of saved requests, `fuzz` sends schema-derived inputs, `diff` lists breaking changes between two specs, `run --contract --coverage` lists operations a run did not reach, and `load` measures latency percentiles with thresholds and ramps |
| **Files and Git** | Plain YAML in a folder, with a Git panel (diff, commit, push, branches, stash, conflicts) on the desktop and a secret scanner (`gostman scan`) before you share |
| **Mock and capture** | Serve saved examples or an OpenAPI spec locally, and record traffic from your own app with rules and held calls |
| **OpenAPI** | Import, sync with a remote spec, a spec viewer with a linter (`gostman lint`), and one-page HTML docs with an optional Try it panel |
| **Secrets** | HashiCorp Vault, AWS, Azure, Google Cloud, KeePassXC, 1Password, Bitwarden and Bitwarden Secrets Manager, plus your OS keychain |
| **Coding agents** | `gostman mcp` lets Claude Code, Codex and Cursor call your API through your collection. Secret values stay masked, the agent reaches only localhost, your own hosts and hosts you allow, and the Agent activity window shows every call |
| **Editor and AI** | A [VS Code extension](docs/vscode.md) with a Send lens, Test Explorer and environment picker; an optional AI assistant with your own key |
| **Sharing** | Encrypted share links built on your machine and never uploaded, and Open in Gostman links |
| **Import and export** | In: Postman, OpenAPI, Insomnia, HAR, WSDL, Bruno, Hoppscotch, Thunder Client, HTTPie, Hurl, Firecamp, RAML, API Blueprint, `.http` files and curl. Out: Postman, OpenAPI, HAR, Bruno, `.http`, Hurl, curl, Markdown, HTML docs and a backup |
| **Code generation** | 21 targets, from cURL, JavaScript, Python and Go to C#, Swift, Rust and PowerShell |
| **Look** | Light and dark, eight palettes, accent colours and custom colours per part of the window, with a contrast check |
| **Speed** | On a busy Intel Core i5-9300H laptop the command line starts in about 40 ms and reads a 20 MB response in about 130 ms. Method and numbers: [benchmarks](docs/benchmarks.md) |

## Install

Download the latest build from the [releases page](https://github.com/kunalgoesbyken/gostman/releases/latest).

| Platform | Get it |
| --- | --- |
| **Windows** | `winget install kunalgoesbyken.Gostman` · [Installer for all users](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-windows-amd64.exe) · [Installer for you only](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-windows-amd64-user.exe) · [Portable zip](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-windows-amd64-portable.zip) |
| **macOS** | `brew install --cask kunalgoesbyken/tap/gostman` · [Universal `.dmg`](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-darwin-universal.dmg) |
| **Linux** | [AppImage](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-linux-x86_64.AppImage) · [`.deb`](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-linux-amd64.deb) · [`.tar.gz`](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-linux-amd64.tar.gz) · AUR: `yay -S gostman-bin` |
| **Command line only** | `curl -fsSL https://gostman.com/install.sh \| sh` (macOS, Linux) · `irm https://gostman.com/install.ps1 \| iex` (Windows PowerShell) · `brew install kunalgoesbyken/tap/gostman-cli` (macOS, Linux) · `scoop bucket add gostman https://github.com/kunalgoesbyken/scoop-gostman`, then `scoop install gostman-cli` (Windows) · `go install github.com/kunalgoesbyken/gostman/cmd/gostman@latest` |

The scripts check the download against `SHA256SUMS`, and the signature of that file when `openssl` 3 or later is installed. Uninstalling and checking a download are covered in [Getting started](docs/getting-started.md#uninstall).

<details>
<summary>Every download, and what each one does</summary>

| Platform | File | Notes |
| --- | --- | --- |
| Windows | [`Gostman-windows-amd64.exe`](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-windows-amd64.exe) | Installer for all users. Needs administrator rights. Adds Start menu and desktop shortcuts and an uninstaller. It also installs the `gostman` command line, and can add it to the system PATH. |
| Windows | [`Gostman-windows-amd64-user.exe`](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-windows-amd64-user.exe) | Installer for you only. No administrator rights needed. Installs into your user profile with the same shortcuts and uninstaller, and updates itself without a prompt. It also installs the `gostman` command line, and can add it to your PATH. |
| Windows | [`Gostman-windows-amd64-portable.zip`](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-windows-amd64-portable.zip) | Portable, no installation: `Gostman.exe` and the `gostman` command line in a `cli` folder beside it. |
| Windows | [`Gostman-windows-amd64-portable.exe`](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-windows-amd64-portable.exe) | The app alone as a single executable, no installation. |
| Windows | [`gostman-cli-windows-amd64.zip`](https://github.com/kunalgoesbyken/gostman/releases/latest/download/gostman-cli-windows-amd64.zip) | The `gostman` command line only. Also `gostman-cli-darwin-arm64.tar.gz`, `gostman-cli-darwin-amd64.tar.gz` and `gostman-cli-linux-amd64.tar.gz` on the releases page. |
| macOS | `brew install --cask kunalgoesbyken/tap/gostman` | Homebrew. Intel and Apple Silicon. The cask removes the download quarantine, so Gostman opens without a warning. |
| macOS | [`Gostman-darwin-universal.dmg`](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-darwin-universal.dmg) | Intel and Apple Silicon. Drag Gostman to Applications, then see the first launch steps below. |
| Linux | [`Gostman-linux-x86_64.AppImage`](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-linux-x86_64.AppImage) | Any distribution. `chmod +x Gostman-linux-x86_64.AppImage` and run it. Newer Ubuntu releases may need `libfuse2`. AppImage managers keep it up to date. |
| Linux | [`Gostman-linux-amd64.deb`](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-linux-amd64.deb) | Debian and Ubuntu. `sudo apt install ./Gostman-linux-amd64.deb`. The app is `gostman-desktop` and the `gostman` command line is in the same package. |
| Linux | [`Gostman-linux-amd64.tar.gz`](https://github.com/kunalgoesbyken/gostman/releases/latest/download/Gostman-linux-amd64.tar.gz) | Other distributions. `sudo tar -xzf Gostman-linux-amd64.tar.gz -C /` Requires GTK 3 and WebKitGTK 4.1. Installs `gostman-desktop` and `gostman` in `/usr/bin`. |
| Arch Linux | [`gostman-bin`](https://aur.archlinux.org/packages/gostman-bin) | Community package in the AUR, maintained by [@softexpert](https://github.com/softexpert). `yay -S gostman-bin` |

The builds are not code-signed yet, so the operating system asks for confirmation the first time:

- **Windows**: SmartScreen shows "Windows protected your PC". Choose **More info**, then **Run anyway**.
- **macOS**: open Gostman once, then go to **System Settings**, **Privacy & Security** and choose **Open Anyway** next to the message about Gostman. Or run `xattr -dr com.apple.quarantine /Applications/Gostman.app` once. Installing with Homebrew skips this.

Windows needs the WebView2 runtime, which ships with Windows 10 and 11; the installer fetches it when it is missing.

</details>

## Use it with a coding agent or VS Code

- **VS Code:** install [Gostman from the Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=Gostman.gostman). It calls the `gostman` command, so install the command line too. See [VS Code extension](docs/vscode.md).
- **Coding agents:** `gostman mcp <workspace>` serves a workspace over MCP, and `gostman init --skill` writes the Agent Skill. [Use from a coding agent](docs/agents.md) starts with how the server keeps an agent safe and how to see what it did.

Install the Agent Skill for the coding agents on your machine:

```bash
npx skills add kunalgoesbyken/gostman --skill gostman
```

<details>
<summary>Or paste this prompt into your coding agent</summary>

```text
Set up Gostman in this project so you can call and test its APIs without curl.

1. If `gostman version` fails, install the gostman command with `go install github.com/kunalgoesbyken/gostman/cmd/gostman@latest`, or download the gostman-cli archive for this platform from https://github.com/kunalgoesbyken/gostman/releases/latest.
2. Run `gostman init --skill` in the project root. Note the workspace folder and the `mcp` registration command it prints.
3. Register that command with your MCP client, using the absolute workspace path.
4. If the project has an OpenAPI spec, run `gostman import <spec> --out <workspace>`. Otherwise ask me which API to call.
5. Send one request with the gostman tools, run the workspace with `gostman run <workspace>`, and tell me what passed.

Never pass --reveal. Keep credentials in {{variables}}, and ask me before calling a host that my saved requests do not already use.
```

</details>

## Secrets and Git

A folder workspace is meant to be committed.

- **Safe to commit:** `gostman.yaml`, `folder.yaml`, the request files, `environments/` and `flows/`. They hold names, URLs, bodies and the values of variables you did not mark secret, so read a diff before you push.
- **Marked secret:** the value lives in the OS keychain on desktop (IndexedDB in the browser). Only the variable name is written to the YAML. Mark every token: an unmarked value is plain text in the environment file, and the app warns when one looks like a credential.
- **Never written to the folder:** OAuth tokens, cookies, request history and secret values.
- **Keep out of Git:** a `.env` file next to `gostman.yaml` is read as `{{process.env.NAME}}` and never written back. A new workspace gets a `.gitignore` for it, `gostman init` adds one to an older workspace, and an existing `.gitignore` keeps every line you wrote: missing rules are added at the end.
- **Check before you share:** `gostman scan <folder>` and the **Scan for secrets** command flag credentials typed into requests and variables. Details: [Variables](docs/variables.md#secret-variables).

## Web version

[gostman.com/web](https://gostman.com/web) runs the same interface in the browser and installs as an app that works offline. Browsers cannot call arbitrary APIs directly, so requests, including any token in them, go through a small proxy. Its code is open source in [`api/proxy.go`](api/proxy.go) and does not store requests or responses; this repository cannot speak for the logs of the host it runs on. To keep tokens off a server you do not run, start `gostman relay` on your computer and choose it under **Preferences**, **Privacy**, or use the desktop app. Data stays in the browser's IndexedDB.

<details>
<summary>How the web app differs from the desktop app</summary>

- The hosted proxy cannot reach `localhost` or private network addresses. Use the desktop app, or run `gostman relay`.
- The web app has no proxy, CA certificate or client certificate settings. Use the desktop app, or start `gostman relay` with `--proxy`, `--cacert` or `--client-cert`.
- A gRPC stream is collected and shown when it ends; messages for a client stream are written up front as a JSON array.
- Responses larger than 3 MB are truncated. The desktop app reads up to 50 MB.

</details>

[gostman.com/tools](https://gostman.com/tools) also has free tools with no account: [curl to code](https://gostman.com/tools/curl-converter), a [HAR viewer](https://gostman.com/tools/har-viewer) and [sanitizer](https://gostman.com/tools/har-sanitizer), a [JWT decoder](https://gostman.com/tools/jwt-decoder), a [Set-Cookie parser](https://gostman.com/tools/set-cookie-parser), an [OpenAPI viewer](https://gostman.com/tools/openapi-viewer) and more. Each result opens in the web app with **Open in Gostman**.

## Documentation

The pages below are also published at [gostman.com/docs](https://gostman.com/docs).

- **Learn:** [Tutorial: test an API](docs/tutorial-first-collection.md) · [Tutorial: API tests in CI](docs/tutorial-ci.md) · [Guides by task](docs/guides.md) · [Scripts and checks](docs/scripting-and-settings.md#checks-and-scripts) · [Fault-test with seedfall](docs/seedfall.md) · [Troubleshooting](docs/troubleshooting.md)
- **Requests:** [Requests and responses](docs/requests-and-responses.md) · [Protocols](docs/protocols.md) · [Variables](docs/variables.md) · [Secrets and network](docs/secrets-and-network.md)
- **Automation:** [Running, load testing and scanning](docs/runner-load-and-scan.md) · [Gostman in CI](docs/ci.md) · [Command line](docs/cli.md) · [Terminal UI](docs/cli.md#gostman-tui)
- **Collections:** [Collections, tabs and Git](docs/collections-and-git.md) · [Folder settings](docs/folder-settings.md) · [Mock server and capture](docs/workspaces-and-mock.md) · [Import, export and OpenAPI](docs/import-export-and-specs.md) · [Sharing and docs](docs/sharing-and-docs.md)
- **Agents and AI:** [Use from a coding agent](docs/agents.md) · [VS Code extension](docs/vscode.md) · [AI features](docs/ai.md)
- **Start:** [Getting started](docs/getting-started.md) · [Preferences and shortcuts](docs/preferences-and-shortcuts.md)

By task, on gostman.com: [test an API online](https://gostman.com/online-api-tester), [gRPC client](https://gostman.com/grpc-client), [WebSocket client](https://gostman.com/websocket-client), [GraphQL client](https://gostman.com/graphql-client), [MCP server testing](https://gostman.com/mcp-client), [API tests in CI](https://gostman.com/api-tests-in-ci), [an API client for the terminal](https://gostman.com/api-client-cli), [a Posting alternative](https://gostman.com/posting-alternative) and [an API client your coding agent can use](https://gostman.com/api-client-mcp-server).

## Translations and contributing

[![Translation status](https://hosted.weblate.org/widget/gostman/svg-badge.svg)](https://hosted.weblate.org/engage/gostman/)

Gostman is translated on [Weblate](https://hosted.weblate.org/engage/gostman/), and native speakers check the first drafts over time. To ask for a language, offer to translate or report a wrong translation, use [issue #15](https://github.com/kunalgoesbyken/gostman/issues/15); [Translating Gostman](docs/translating.md) explains how.

Issues and pull requests are welcome. For anything larger than a small fix, please open an issue first to agree on the approach. [CONTRIBUTING.md](CONTRIBUTING.md) covers how to build, test and release.

Gostman is a native desktop application built with Go and [Wails](https://wails.io), released under the [MIT licence](LICENSE). The icons on the website and in the documentation are the [Solar Icon Set](https://www.figma.com/community/file/1166831539721848736) by 480 Design, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
