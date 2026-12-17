# Use from a coding agent

`gostman mcp` serves a workspace over the Model Context Protocol, so Claude Code, Codex, Cursor and other MCP clients can call your APIs through Gostman in place of `curl`. The server enforces the safety rules itself; none of them depends on the agent following instructions.

- **Values stay hidden from the agent.** It reads `{{API_TOKEN}}`, never the token, and a secret is filled in only at an address where one of your own requests already sends it.
- **Protected environments stay out of reach.** An environment marked **Protected** in the app is refused when the server starts or when the agent switches to it with `set_environment`, and a mark added while the session runs stops the next send. See [Protected environments](variables.md#protected-environments). Start the server with `--allow-protected` only when you want the agent to send to it, and the list of hosts above still applies. The agent cannot change the mark: it is not a variable, so `set_variables` and `save_request` leave it alone.
- **Only hosts you chose.** An agent can reach localhost, the hosts of requests you wrote, hosts you allow in the app and hosts you add with `--allow-host`. Any other host is refused.
- **Your Kerberos ticket stays yours.** The agent cannot use the ticket of your own session for Negotiate auth unless you start the server with `--allow-kerberos`; without it a Kerberos request comes back as unavailable. The hosts above still apply.
- **It runs on your machine.** The server is a local process and sends requests straight to those hosts. What it keeps (responses, saved requests, a journal of changes) stays in the app's data folder and your workspace.
- **You can see everything it did.** Every call appears in the desktop app's History under its session name, and the [Agent activity](#see-what-an-agent-did) window lists the calls, hosts and saved requests of each session. The details are under [Safety](#safety).

```bash
gostman init
claude mcp add gostman -- gostman mcp --workspace /path/to/project/gostman --var-from-env API_TOKEN
```

`gostman init` creates the workspace in the current folder, or in a `gostman` folder inside it when the current folder already holds other files, such as a repository root. It never overwrites a file, adds a `.gitignore` for `.env` files when the workspace has none, and it prints the registration command with the workspace's absolute path, because MCP clients start the server from their own folder. For other clients, register the command `gostman` with the arguments `mcp --workspace <path>`.

Add your requests before the agent needs them, in the app or with `gostman import openapi.yaml --out <path>`: the agent gets the value of `API_TOKEN`, or of any other secret, only for addresses where one of your own requests sends `{{API_TOKEN}}` (see [Safety](#safety)).

In VS Code, the [VS Code extension](vscode.md) runs collections and flows from the editor.

## Tools

| Tool | What it does |
| --- | --- |
| `list_requests` | Lists saved requests with their ids, folders, tags, and whether they have checks and examples. |
| `get_request` | Shows one request in full, credentials masked; `options` lists only the settings changed from the defaults. |
| `send_request` | Sends a saved request, or an ad hoc one, with scripts, assertions, cookies and tokens. `variables` win over the environment and the request's own Vars for the rest of the session. Placeholders that no variable defines are listed under `unresolved`, and secrets Gostman did not fill in for this address under `withheld`. |
| `run_folder` | Runs a folder or the whole workspace; `tags` and `exclude_tags` pick a subset, `data` (one object per iteration; its fields win over the environment and the request's own Vars) and `iterations` repeat it, at most 100 times. Requests sent with undefined placeholders are listed under `unresolved`, even when they passed. |
| `last_response` | Shows the last response a request got in this session and compares it with a saved example: status, content type and the JSON paths that differ. `shape_only` compares only structure and types. |
| `save_request` | Creates a request, or changes one by id (a [linked request](collections-and-git.md#link-a-request-in-another-place) is refused: change the request it points at): name, description, folder, method, URL, headers, body, tags, assertions and extraction rules. An extraction rule such as `{"name": "token", "source": "body", "expression": "$.token"}` on a login request keeps the token in the session, so later requests use `{{token}}` and the agent never sees its value. |
| `import_requests` | Adds requests from an OpenAPI or Swagger spec, a Postman, Insomnia or Bruno collection, a HAR file, `.http` requests or a curl command, given as text or fetched from an address. Scripts and OAuth 2.0 settings are left out; the collection settings of a Gostman export (headers, auth, checks) are adopted only when the workspace has none. |
| `list_environments` | Lists environments and the names of their variables, inherited ones included; `extends` names the parent environment, `problem` says why a chain cannot be used, and `secret` names the ones whose values come from you. |
| `set_environment` | Switches the active environment for the session. Variables set by earlier requests are cleared; cookies and OAuth 2.0 tokens are kept. |
| `set_variables` | Saves plain values such as `baseUrl` in an environment file; a new name creates the environment. The session uses them once that environment is active (`set_environment`). |
| `changes` | Lists what agents saved, imported or changed recently (`since`, such as `5m` or `2h`, default `1h`; `mine` for this session only), oldest first, with the session that did it. See [Safety](#safety). |
| `lint_spec` | Checks an OpenAPI or Swagger document with the rules of `gostman lint`. |
| `scan_secrets` | Looks for credentials typed into the workspace, as `gostman scan` does. |
| `load_test` | Sends one saved request repeatedly: at most 20 at once, 30 seconds and 5,000 requests. Like the other tools, it lists the secrets it left out under `withheld`. |
| `start_mock`, `stop_mock`, `mock_status` | Run a mock server on localhost from the saved examples. |

Tools return JSON both as text and as structured content, describe themselves with read-only and destructive hints, and report progress during `run_folder` (requests done out of the planned total) and `load_test` when the client asks for it. While a request, a run or a load test is going on, `list_requests`, `get_request`, `save_request`, `import_requests`, `lint_spec` and `scan_secrets` still answer; tools that use the session's cookies and variables wait for it to finish.

![The tools gostman mcp offers an agent: list_requests, get_request, send_request, run_folder, last_response, save_request, import_requests, the environment and variable tools, lint_spec, scan_secrets, load_test and the mock server tools](../screenshots/term-mcp-tools.webp)

### A collection as tools

`--expose-tag <tag>` turns every request with that tag into a tool of its own, named after the request, with the request's description as the tool's description. The description ends with the tool's arguments, so a parameter that the description lists but the tool does not take, such as one documented by an OpenAPI import, keeps its saved value. Each `{{variable}}` in the request's address, headers and body becomes a parameter; variables the active environment does not define are required. Secret and credential-named variables and credential headers are never parameters. Values given to a tool apply to that call only, win over every other value with that name (session values included) and must be plain: a value that holds `{{...}}`, reads a file or holds the value of a variable or credential is refused.

```bash
gostman mcp --workspace api --expose-tag agent
```

## Safety

- **Secrets stay out of the conversation.** Requests reference `{{name}}`; values are filled in inside Gostman and replaced with their names in everything returned, including URL-encoded, base64 and JSON-escaped echoes. Variable values shorter than six characters, with fewer than four different characters, or such as `true` and `null`, are not treated as secrets; passwords, tokens and keys in a request's auth settings are, from three characters. This guards against accidental exposure; it is not a barrier against a value the server returns in a transformed form.
- **Only secret values are hidden, never names.** A request, folder or field name is replaced only when it contains a value Gostman learned as a secret. Rows of a Form URL-encoded or Multipart body are read by field name: for the row `password` with the value `hunter22`, the value is hidden and the word `password` is not.
- **A member called `key` in a JSON body is hidden only when it looks like a secret.** `{"key": "page-1"}` can name an entry or hold an API key, so Gostman looks at the value: it is hidden when it starts like a known credential (`sk_`, `ghp_`, `AKIA`, `eyJ` and similar), has 16 or more characters, or has 8 or more characters with both letters and digits, and when a member with a secret-like name (`token`, `password`, `secret` and so on) sits next to it or around it. A short plain value such as `page-1` or `name` is not hidden, and neither is a short secret such as `hunter2` that stands alone under a bare `key`, so keep short secrets in a variable marked secret. Members with other secret-like names (`api_key`, `token`, `password`) always hide their value. A Form URL-encoded or Multipart row called `key`, a header, a query parameter and a variable called `key` are still hidden whatever the value.
- **The agent can only call hosts you chose**: localhost, the hosts your own requests use, the hosts you allow in the app and the hosts you add with `--allow-host`. `--allow-host` takes a host name (`api.example.com`), an IP address, a CIDR range (`10.0.0.0/24`), a subdomain pattern (`'*.internal.example'`, which covers every subdomain at any depth but not `internal.example` itself) or `'*'` for any host, and can be repeated. A range matches addresses written as an IP address, not a name that happens to resolve into it, and a pattern matches names. An address must be written the usual way: a number such as `2130706433`, or a short, hexadecimal or octal form such as `127.1`, `0x7f.1` or `0177.0.0.1`, matches no range and cannot be allowed. A malformed value stops the server at startup with a message. The list checks the host in the address, not where it resolves, so an allowed name that points at a private or loopback address is still contacted; `--block-private` closes that by checking the resolved address too and refusing private and loopback ones, whatever the list says. A refused request comes back with a hint telling the agent to ask you rather than reach the host another way, and the refusal is recorded so you can allow the host in the app (see [Allow a refused host](#allow-a-refused-host)). The same list applies to fetching a spec for `import_requests` or `lint_spec`, to `load_test` and to every redirect a request follows.
- **Secrets go only where your requests send them.** In an agent session, Gostman fills in a secret only for an address (scheme, host and port) where one of your own requests already sends that same secret. Secrets are variables you marked secret, variables named like credentials (`token`, `apiKey`, `password` and so on), values linked to a secret manager, values passed with `--var-from-env`, and OAuth 2.0 tokens. This holds for ad hoc requests, requests the agent created or changed, and `--expose-tag` tools, and localhost counts like any other address: `http://localhost:3000` and `http://127.0.0.1:3000` are different addresses. Elsewhere the placeholder is sent as written, the OAuth 2.0 token is left out, and the result lists the name under `withheld` with a hint telling the agent to ask you. Your folder and collection scripts see secrets only for addresses where your own requests run them. A token that a login request extracts can go back to the address that issued it, and values the agent passes in `variables` or `data` are its own. Cookies work the same way: a cookie goes back only to the address (scheme, host and port) that set it, so a session cookie from `http://localhost:3000` is not sent to `http://localhost:4000`. The CLI and the app keep the usual cookie rules. To let the agent use a secret somewhere new, save a request of yours that sends it there.
- **Agent work never widens these lists.** Requests the agent creates or imports, requests whose scheme, host or port the agent changes, and requests the agent adds a `{{placeholder}}` to do not count; other edits to your request, such as a new path, an assertion or an extraction rule, keep it yours. Values the agent writes with `set_variables` or brings in with an import are ignored when the lists are worked out, until you change them yourself. The ids and value fingerprints are kept in `.gostman/agent-requests.json` and `.gostman/agent-variables.json`; to make a request yours again, remove its id from the first. A host that comes from a variable, such as `{{serverB}}`, is not allowed just because the variable exists: an agent that can edit files can edit `folder.yaml` or an environment file too, so only a request you wrote or a host you allow yourself counts.
- **A request the agent re-addresses does not send your literal credentials.** When the agent changes the host or port of one of your requests, or adds a `{{placeholder}}` to it, the request becomes the agent's. Credentials typed into it or into its folders (an `Authorization` header, a basic-auth password, an API key value, a header with a credential-like name and a literal value) are then left out, and the result lists them under `withheld` with the same hint. Unchanged requests, and changes to the path or query only, still send them. Keep credentials in variables to let the agent's requests use them where your own requests do.
- **No literal credentials are written.** `save_request` refuses a value that matches any variable or credential; write `{{name}}` instead. `set_variables` and `import_requests` refuse the values of credentials and of credential-named or secret variables, literal `Authorization` and `Cookie` headers, and values that look like tokens to `gostman scan`. `set_variables` also refuses credential-named variables, and variables you marked secret or linked to a secret manager cannot be changed. Requests the agent creates with `save_request` inherit auth from their folder and collection, like new requests in the app; confinement still applies to what they send.
- **Imports are inert.** Scripts, OAuth 2.0 settings and the values of secret variables are left out of what an agent imports, and imports that read local files with `{{$file(...)}}` or run local commands are refused. Import those yourself in the app or with `gostman import`.
- **Agents use the tools, never `--reveal`.** `gostman send --reveal` prints secret values in plain text for people and CI scripts. The Agent Skill (`gostman init --skill`) tells agents to use the MCP tools and never to pass `--reveal`; an agent that can run shell commands could still call it, so deny `gostman send --reveal` in its command permissions.
- **No local files or commands.** Agent sessions never read files with `{{$file(...)}}` and never run `stdio:` MCP commands.
- **State carries across calls.** Cookies, OAuth 2.0 tokens and variables last for the session.
- **Small answers.** Bodies are capped at 8 KB by default. The agent can narrow one with a JSONPath (`select`) or raise the cap up to 256 KB (`max_body_bytes`).
- **Links.** `list_requests` shows a linked request with the method and address of its source, `get_request` and `send_request` use that definition, and the mock server serves its examples; a link with no valid source shows a `problem` and cannot be read or sent. An agent cannot create or edit a link, and a link adds no host to the allowlist, because the allowlist follows who wrote the request that owns the address.
- **Shared work.** Requests the agent saves are YAML files in the workspace, visible in the app and in Git. Two agents, or an agent and you, can edit the same request, so every request and environment has a `revision`, a short digest of the file that stores it, scrambled with a key that only that server process holds, so it can be compared but not used to guess what the file contains (a `revision` is only good for the session that was given it). `get_request`, `list_environments`, `save_request` and `set_variables` return it, the server remembers the last one it showed for each item, and `save_request` or `set_variables` refuses to write over an item that changed since then (or since the `revision` argument, for clients that do not keep a session), telling the agent who changed it and when so it can read the item again and merge. A first write to an item the session never read is allowed. Every write an agent makes is appended to `.gostman/changes.jsonl` (kept out of Git by the `.gitignore` that `gostman init` writes; the last 1,000 entries are kept once it passes 2,000), with the session that made it: name it with `--session <name>` or `GOSTMAN_SESSION`, otherwise it is `agent-` and four random characters. The `changes` tool and `gostman changes [folder] [--since 5m] [--mine --session NAME] [--json]` read that journal. The check covers agents using `gostman mcp`; the Gostman app does not check revisions or write to the journal, so its changes appear in a refusal as made outside an agent session.

The OAuth 2.0 authorization code, implicit and device code grants need a person to sign in in a browser, so an agent cannot start them; pass a token you already have with `--oauth-token-env NAME` or `--oauth-refresh-token-env NAME` and it is hidden from the agent like any credential. WebSocket requests are not available to agents.

## See what an agent did

In the desktop app, open **Agent activity** from the command palette (Ctrl+K or Cmd+K). It shows what agents did through `gostman mcp`, using the data the app already keeps:

- **Sessions** groups the calls in History by session name (the `--session` name, or `agent-` and four characters). Each call shows its time, method, request, address with secrets masked and status; select one to open it with the response it got. Under a session you also see the hosts it called and the requests and environments it saved or changed, read from `.gostman/changes.jsonl`.
- **Hosts** lists the hosts agents can call and why each is allowed: one of your saved requests sends to it (with those requests listed so you can open them), you allowed it here, or it is localhost. Above them it lists the hosts an agent tried and was refused, each with an **Allow** button. A host that agents called but that no saved request reaches now is marked, because it came from `--allow-host` or from a request that has since changed. The same view lists the requests an agent created or re-addressed and the values it wrote, which never widen the list.

The hosts of your saved requests are worked out each time one changes, so change or delete the requests that send to a host to stop agents calling it. A host you allowed has a **Revoke** button. Hosts added with `--allow-host` belong to the running server process, so the app cannot list them, and a server started with `--allow-host '*'` reaches any host.

Calls appear in any storage; the hosts and the saved changes need the workspace folder that the server uses to be the one open in the app, because they live in its `.gostman` folder. The window is part of the desktop app. On the web, or from a terminal, `gostman changes` lists what agents saved and `gostman hosts` lists the refused and allowed hosts.

### Allow a refused host

When the server refuses a host, for example the address behind a `{{serverB}}` variable you just added, it records the host. Open **Agent activity**, choose **Hosts** and press **Allow** next to it. The running `gostman mcp` picks the approval up on the agent's next call, so there is no restart, and **Revoke** takes it back the same way. An allowed host is kept for that workspace only, and it widens the host list and nothing else: secrets, tokens and scripts still go only where your own requests send them, and `--block-private` still applies.

Without the desktop app, run `gostman hosts` in the workspace to see the refused hosts, `gostman hosts allow <host>` to allow one (it asks you to confirm and needs a terminal) and `gostman hosts revoke <host>` to take it back.

Approvals are not stored in the workspace. They live in the Gostman data folder, in a file named after the workspace path that only the app and `gostman hosts` write, so an agent that edits `folder.yaml`, an environment file or anything under `.gostman` cannot allow a host, and no MCP tool can either. The limit is the same as for `gostman send --reveal`: an agent that can write files in your data folder or run commands as you with a terminal of its own can still forge an approval. Keep the agent's file access to the project and deny it shell commands that run `gostman hosts allow`. Only exact hosts can be allowed this way (up to 500 per workspace); patterns and `*` belong to `--allow-host`. The refused list keeps the newest 100 hosts, and an agent can fill it with hosts of its own, so check the name before you press **Allow**. If the data folder cannot be found (no `APPDATA` or `HOME`) or lies inside the workspace, approvals are switched off and the server says so in its log. An allowed host only passes the host check: secrets, tokens and scripts still go only to the addresses your own requests use, and `--block-private` still applies.

## Server options

Every response the agent gets is also handed to the Gostman desktop app on the same machine, which lists it in History and in the request's response panel, labelled with the session name, so you can review what the agent sent and what came back. The responses go to the app's data folder, never to the workspace, with every variable value, credential header and cookie hidden as in the agent's answers, so the stored copy holds nothing the agent was not shown. Requests that arrive this way lose their scripts, OAuth sign-in, local commands and file reads before they reach History. `--keep-responses=false` turns this off.

`gostman mcp` takes `--workspace`, `--env`, `--allow-protected`, `--allow-kerberos`, `--var`, `--var-from-env`, `--env-file`, `--secrets`, `--secrets-env-file`, `--allow-host`, `--block-private`, `--expose-tag`, `--oauth-token-env`, `--oauth-refresh-token-env`, `--session` and `--keep-responses`, plus the network flags of `gostman run`: `--timeout` (milliseconds, or `none` to let every request wait for its answer, for example while you debug the server it calls), `--insecure`, `--cacert`, `--client-cert`, `--client-key`, `--client-cert-pass-env`, `--proxy` and `--noproxy`. See [Command line](cli.md).

### Over HTTP

stdio is the default. `--listen <port>` serves the same tools over Streamable HTTP at `http://127.0.0.1:<port>/mcp`, for clients that connect to a running server:

```bash
gostman mcp --workspace api --listen 3401
claude mcp add --transport http gostman http://127.0.0.1:3401/mcp --header "Authorization: Bearer <token>"
```

The server binds to 127.0.0.1 only, refuses requests whose `Host` or `Origin` is not a loopback address, and requires the bearer token it prints when it starts. Set `GOSTMAN_MCP_TOKEN` (at least 24 characters) to keep the same token across restarts. Every connected client shares one session.

### Protocol versions

The server speaks MCP 2025-11-25 and earlier, which start with `initialize`, and the stateless 2026-07-28 revision, where every request carries its protocol version and client capabilities in `_meta` and `server/discover` reports the supported versions. Over HTTP, 2026-07-28 requests must send `MCP-Protocol-Version`, `Mcp-Method` and, for `tools/call`, `Mcp-Name` headers that match the body; a mismatch is refused with `400`.

## Agent Skill

`skills/gostman/SKILL.md` in the repository is an [Agent Skill](https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview) that teaches coding agents to use Gostman's MCP tools and command line. `gostman init --skill` writes it to `.claude/skills/gostman/SKILL.md` in the current folder, where Claude Code finds it; an existing file is left as it is. For other agents, copy the file to the folder they read skills from, or use the [skills CLI](https://vercel.com/docs/agent-resources/skills) as shown below.

## Set up with your coding agent

Install the Gostman Agent Skill for the coding agents on your machine:

```bash
npx skills add kunalgoesbyken/gostman --skill gostman
```

Or copy this prompt into your coding agent, from your project:

```text
Set up Gostman in this project so you can call and test its APIs without curl.

1. If `gostman version` fails, install the gostman command with `go install github.com/kunalgoesbyken/gostman/cmd/gostman@latest`, or download the gostman-cli archive for this platform from https://github.com/kunalgoesbyken/gostman/releases/latest.
2. Run `gostman init --skill` in the project root. Note the workspace folder and the `mcp` registration command it prints.
3. Register that command with your MCP client, using the absolute workspace path.
4. If the project has an OpenAPI spec, run `gostman import <spec> --out <workspace>`. Otherwise ask me which API to call.
5. Send one request with the gostman tools, run the workspace with `gostman run <workspace>`, and tell me what passed.

Never pass --reveal. Keep credentials in {{variables}}, and ask me before calling a host that my saved requests do not already use.
```
