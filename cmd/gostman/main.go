package main

import (
	"context"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"runtime/debug"
	"strings"
	"syscall"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/versioncheck"
)

const (
	exitPassed = 0
	exitFailed = 1
	exitUsage  = 2
	exitHelp   = -1
	exitUnsent = 3

	programName    = "gostman"
	flagParseError = "parse error"
	usageHint      = `Run "gostman help" to see the commands and flags.`
	usage          = `Usage:
  gostman run <export.json | workspace folder | Bruno folder | Postman, Insomnia, .http or .hurl file> [flags]
  gostman flow run <name | flow.yaml> [--workspace <folder | export.json>] [flags]
  gostman flow list [--workspace <folder | export.json>] [--json]
  gostman history [workspace folder | export.json] [flags]
  gostman send [flags] <request>
  gostman send [flags] <METHOD> <url>
  gostman load <export.json | workspace folder> --request <name> [flags]
  gostman load --workspace <path> --request <name> [flags]
  gostman load [flags] <METHOD> <url>
  gostman mcp [flags]
  gostman changes [workspace folder] [flags]
  gostman hosts [allow <host> | revoke <host>] [workspace folder]
  gostman tui [folder | export.json] [flags]
  gostman mock [workspace folder] [flags]
  gostman docs <workspace folder | export.json> [flags]
  gostman capture --upstream <url> [flags]
  gostman relay [flags]
  gostman serve --dir <built web app> [flags]
  gostman scan <workspace folder | export.json> [flags]
  gostman negative <workspace folder | export.json> [flags]
  gostman fuzz <spec file | address> --base-url <url> [flags]
  gostman lint <spec file | address> [flags]
  gostman diff <old spec> <new spec> [flags]
  gostman init [folder] [--skill]
  gostman import <file | folder> --out <workspace folder> [flags]
  gostman export <workspace folder> --format <format> --out <path>
  gostman version

run
  Run every request of a Gostman export or workspace folder in order, with its
  scripts, checks, extraction rules, cookies and OAuth 2 tokens. A Bruno
  collection folder (bruno.json or opencollection.yml), a Postman collection,
  an Insomnia export and a .http, .rest or .hurl file are converted in memory.

  --env <name>          environment to use (default: the first one); in an
                        export with environments per collection, each
                        collection uses its own environment of that name or
                        the shared one; with --folder, one environment, which
                        can be named Collection/Name
  --allow-protected     send to an environment marked protected in the app
                        (without it such an environment is refused, exit 2;
                        environments that are not marked are unaffected)
  --folder <name|path>  run only this folder, for example auth or auth/tokens
  --var <key=value>     set a variable; it wins over the environment, folder
                        and request variables (repeatable)
  --var-from-env <NAME> set the variable NAME, and {{process.env.NAME}}, from the
                        environment variable NAME, so the value is not typed
                        or stored; it counts as secret (repeatable)
  --no-prompt           do not ask for {{?name}} values (send and run). In a
                        terminal they ask, before sending, for each one that
                        --var, --var-from-env, --env-file and the --data file
                        of run do not give, hide what you type for a secret
                        and ask again when a value does not fit its type;
                        without a terminal, or with this flag, the
                        placeholder is left as written
  --secrets             allow variables that reference a secret manager
                        (Vault, AWS, Azure, Google Cloud, 1Password,
                        Bitwarden, Bitwarden Secrets Manager) to be read
                        with the credentials in the process environment; off
                        by default so that a collection you did not write
                        cannot use them (also for send and mcp)
  --secrets-env-file <file>
                        like --secrets, with the connection settings read from
                        KEY=value lines; the process environment wins
  --bail                stop at the first failure
  --retry <n>           send a request that fails again, up to n more times
                        (0 to 10), and report "passed on attempt 3"
  --strict              exit 1 when the run passed but left something
                        unchecked: an undefined variable, a 4xx or 5xx without
                        checks, an unknown method, body type or auth type, a
                        field written twice, or no request at all
  --delay <ms>          wait between requests
  --timeout <ms|none>   timeout for requests that do not set their own; none
                        waits for the answer however long it takes (not with
                        --every, where a request set to no timeout waits for
                        this timeout, or 30 seconds, instead)
  --insecure            skip TLS certificate verification
  --network <preset>    send every request on a simulated network, whatever its
                        own or its folder's setting: fast3g, slow3g, latency,
                        flaky or offline; none turns simulation off. The report
                        timings include the added delay
  --latency <ms>        custom conditions: delay added to every round trip
                        (connect, TLS, request to first byte)
  --down <kbit/s>       custom conditions: download speed limit (0 = unlimited)
  --up <kbit/s>         custom conditions: upload speed limit (0 = unlimited)
  --drop-rate <pct>     custom conditions: percentage of requests lost, half
                        refused before they are sent and half reset after
  --seed <n>            seed for the drops; without it a seed is picked and
                        printed, so the same run can be repeated. Parallel
                        runs draw from one seeded sequence in send order
                        (--network takes a preset on its own; the four custom
                        flags do not combine with it, and none of these flags
                        apply to a monitor started with --every)
  --allow-files         let {{$file(path)}} and {{$fileBase64(path)}} read
                        files; relative paths start at the workspace folder or
                        the folder of the export file; off by default so that
                        a collection you did not write cannot send your files
                        (also for send and load)
  --allow-aws-profiles  let AWS Signature V4 auth use a profile from your AWS
                        files (~/.aws/credentials and ~/.aws/config, or
                        AWS_SHARED_CREDENTIALS_FILE and AWS_CONFIG_FILE),
                        with its keys, its SSO login from aws sso login or
                        its credential_process command; off by default so
                        that a collection you did not write cannot sign with
                        your accounts (also for send, load and flow)
  --data <file>         run once per row of a CSV (header row), XLSX (first sheet,
                        header row) or JSON (array of
                        objects) file; a row's values win over --var and the
                        environment, folder and request variables, and the
                        variables iteration and iterationCount are set
  --iterations <n>      repeat the run n times, or use only the first n data rows
                        (at most 10000 iterations; more exits with status 2)
  --row <n,m>           run only these data rows (from 1, comma list,
                        repeatable), in file order and numbered as in a full
                        run, to rerun the rows that failed
  --row-label <column>  name each iteration in reports by this data column,
                        as in "Login [iteration 3: expired token]"
  --stream-timeout <s>  time budget for each streaming (SSE) request in a run
                        (default 10 seconds, at most 100 events unless the
                        request sets its own); the report says how it ended
  --parallel <n>        send up to n requests of an iteration at once;
                        iterations run one after another, and requests sent
                        together see only values written before they started
  --only <name>         run only requests with this name, id or Folder/Name
                        (repeatable)
  --tags <a,b>          run only requests with at least one of these tags
                        (comma list, repeatable)
  --exclude-tags <a,b>  skip requests with any of these tags (comma list,
                        repeatable); combines with --folder, --only and --tags
  --env-file <file>     read KEY=value lines, or a Postman environment file,
                        as variables (--var wins); they count as secret for
                        --redact
  --reporter <format[:file]>
                        text, json, junit, html or markdown (default text);
                        with :file the report goes to that file (repeatable,
                        at most one without a file, which prints to stdout)
  --output <file>       write the report given without a file to this file;
                        when every report goes to a file, the text summary is
                        still printed to stdout
  --redact              replace secret values in the report with {{name}}:
                        variables marked secret or with sensitive names,
                        secret manager, --var-from-env and --env-file values,
                        tokens, credentials and cookies; other values such as
                        base_url stay readable. On by default when a CI service
                        is detected (CI, GITHUB_ACTIONS, GITLAB_CI and so on);
                        --redact=false shows the values
  --contract <spec>     check every HTTP response against this OpenAPI spec
                        (file or address): the status, the content type and
                        the body schema of the operation with the same method
                        and path; a mismatch fails the run like any check
  --update-snapshots    rewrite the stored value of every "matches snapshot"
                        check that failed with the response it got (ignored
                        paths are kept, secret-looking fields are not stored);
                        the run passes those checks. Workspace folders only
  --coverage            with --contract: list the operations and documented
                        responses of the spec the run did not exercise
  --min-coverage <n>    with --contract: fail the run (exit 1) when fewer than
                        n percent of the spec's operations were called
  --cacert <file>       trust the PEM or DER certificates in this file as well
                        as the system's (repeatable)
  --client-cert <file> --client-key <file>
                        present this PEM certificate and key to every host; a
                        PFX/P12 file, or a PEM file that holds the key, needs
                        no --client-key
  --client-cert <host=cert,key>
                        present this certificate and key to this host only
                        (host=file.p12 for a PFX/P12 file); *.example.com
                        covers subdomains (repeatable)
  --client-cert-pass-env <NAME>
                        read the passphrase of encrypted keys and PFX/P12
                        files from this environment variable
  --proxy <url>         send every request through this http, https, socks5 or
                        socks5h proxy (user:pass@host:port works), pac:<url> to
                        pick by a PAC script, system, or none. It wins over a
                        proxy set on a request or folder; without it those and
                        gostman.yaml apply, then HTTPS_PROXY, HTTP_PROXY and
                        NO_PROXY, then the operating system's proxy
  --noproxy <hosts>     comma-separated hosts that skip --proxy; *.example.com
                        matches subdomains
  --resolve <h:p:ip>   connect host:port to this address instead of resolving
                        it, like curl --resolve (repeatable; * for any port)
  -4, -6                connect over IPv4 only or IPv6 only
                        These also apply to gRPC, OAuth 2 token requests and
                        sendRequest in scripts. A workspace folder's
                        gostman.yaml network section is applied first; these
                        flags win over it.
  --oauth-token-env <NAME>
                        use this environment variable as the access token of
                        requests whose OAuth 2 grant needs a browser sign-in
                        (authorization code, device code)
  --oauth-refresh-token-env <NAME>
                        exchange this refresh token for an access token for
                        those requests
  --flow <name|file>    run this flow of the collection instead of every
                        request (see flow)
  --every <duration>    run again on this interval (1s or more, for example 30s,
                        5m, 1h) until interrupted, and print one line per run
                        instead of the full report; reports given with
                        --reporter file:path are rewritten each time with the
                        latest run. The next run starts when the interval has
                        passed since the last one started. The exit status is
                        the worst of the runs: 3 if any request got no
                        response, else 1 if any run failed, else 0; Ctrl+C
                        stops the loop and drops the run in progress
  --times <n>           with --every, stop after n runs
  --until-fail          with --every, stop at the first run that fails
  --record              save each run's summary to the run history (--every
                        does this unless --no-record is given): times, counts,
                        each request's status and duration, failed check
                        messages; never response bodies, and secret values
                        and URL queries are removed. In a workspace folder it
                        is .gostman/runs/ (kept out of Git),
                        otherwise a folder in the user configuration directory
  --no-record           with --every, do not save a history
  --keep <n>            keep the last n recorded runs (default 200)
  --compare <last|file> print what changed since the previous run: each
                        request's status, duration (50% and 100 ms or more),
                        failed checks, and requests added or removed,
                        matched by request id. last compares with the last run
                        saved for the same target and saves this one for the
                        next time (--no-record keeps the old one); a file is a
                        JSON report from --reporter json:<file>. Printed to
                        stderr; does not apply to --every
  --fail-on-regression  with --compare, exit 1 when a request newly fails, a
                        check newly fails, a status code changes or a request
                        got slower, if the run itself passed
  --keep-responses      keep every response (status, headers, body, time) for
                        the desktop app, which lists it in History and in the
                        response panel of the request with this command as
                        its source. They go to the app's data folder, never
                        the workspace, and follow the app's limits (by
                        default the last 10 per request, bodies up to 2 MB)
  --notify <url>        post a JSON summary to this address when a run fails.
                        Slack, Microsoft Teams (webhook and Workflows),
                        and Discord webhook addresses get the message shape
                        they expect; others get the JSON summary. The address
                        is a secret and is never printed. With --every, one
                        message is sent when a run starts failing and one when
                        it passes again, not one per failing run
  --notify-env <NAME>   read the --notify address from this environment
                        variable
  --notify-on <when>    fail (default) or always: also post passing runs

flow
  Run a flow: saved requests chained one after another, tried again until they
  pass, with another step to go to when one fails, conditions, loops over a
  list in a response and values passed from one response to the next. Flows
  are kept in flows/*.yaml of a workspace folder and in Gostman exports. The
  exit status follows the flow: a failure the flow handles, by trying again or
  by going to another step, does not fail it; an End step can fail it.

  run <name|id|file>    the flow to run: its name or id, or a flow YAML file
  list                  print the flows with their number of steps and ids
  --workspace <path>    workspace folder or export file (default: the current
                        folder, or the workspace that holds the flow file)
  --env, --allow-protected, --var, --var-from-env, --env-file, --secrets,
  --secrets-env-file, --timeout, --insecure, --allow-files,
  --allow-aws-profiles, --stream-timeout, --reporter, --output,
  --redact, --contract, --network, --latency, --down, --up, --drop-rate, --seed
                        as for run
  --every, --times, --until-fail, --record, --no-record, --keep, --compare,
  --fail-on-regression, --notify, --notify-env, --notify-on, --keep-responses
                        as for run
  --cacert, --client-cert, --client-key, --client-cert-pass-env, --proxy,
  --noproxy             as for run
  --oauth-token-env, --oauth-refresh-token-env
                        as for run
  --json                with list: print the flows as JSON

history
  Show the runs saved by --every and --record for a workspace folder (default:
  the current folder) or export file: the latest runs, the pass rate, and for
  each request how often it failed and its 50th and 95th percentile duration.

  --target <name>       only runs of this flow or --folder
  --limit <n>           only the last n runs (default: every saved run)
  --json                print the trend and the saved runs as JSON

send
  Send one request through the same pipeline. Stdout gets only the response
  body, or only the selected value with --select, so it can be piped; the JSON
  summary and warnings go to stderr. With --json, stdout gets one JSON
  document with the summary and the body. Secret values are replaced with
  {{name}} in what is printed unless --reveal is given, as with run --redact;
  other values such as base_url stay readable.

  <request>             id, name or Folder/Name of a saved request
  <METHOD> <url>        a request that is not saved
  --workspace <path>    workspace folder, export file or a Postman, Insomnia,
                        .http or .hurl file (default: the current folder when
                        it is a workspace)
  --env, --allow-protected, --var, --var-from-env, --env-file, --timeout,
  --insecure, --allow-files, --allow-aws-profiles
                        as for run
  --network, --latency, --down, --up, --drop-rate, --seed
                        as for run; the JSON summary gets a simulated object
                        with the conditions, the delay they added and the seed
  --cacert, --client-cert, --client-key, --client-cert-pass-env, --proxy,
  --noproxy             as for run
  --oauth-token-env, --oauth-refresh-token-env
                        as for run
  -H, --header <name: value>  add a header to an unsaved request (repeatable)
  -d, --data <body>     body of an unsaved request
  --select <jsonpath>   print only this part of a JSON response body
  --max-body <bytes>    print at most this much of the body (default 8192)
  --include-headers     include the response headers in the summary
  --keep-responses      keep the response for the desktop app, as for run
  --no-prompt           as for run: do not ask for {{?name}} values
  --json                print one JSON document: the summary with the body in
                        body.text and its encoding (utf8 or base64) in
                        body.encoding, and a timings object with the dnsMs,
                        connectMs, tlsMs, firstByteMs and downloadMs of the
                        phases that happened
  --reveal              print secret values and credentials as they are, for
                        example a token for the next command; anything that
                        reads the output sees them, so keep it out of logs
                        and never use it from a coding agent

load
  Send one request many times at once and report throughput, latency
  percentiles, status codes and errors. Dynamic variables such as {{$guid}} are
  generated again for every request. Only target systems you own or have
  permission to test.

  --workspace <path>    workspace folder or export file, instead of giving it
                        first
  --request <name>      saved request (id, name or Folder/Name) of the workspace
                        or export file given first or with --workspace
  <METHOD> <url>        a request that is not saved; -H, --header and -d, --data
                        describe it as for send
  --concurrency <n>     simultaneous requests (default 10, at most 500)
  --duration <time>     how long to keep sending, for example 30s (default 10s
                        unless --requests is set; at most 10m)
  --requests <n>        stop after n requests (at most 1000000)
  --rps <n>             cap the total requests per second
  --ramp <time>         start the workers one after another over this time
  --fail-status <code>  count this status and above as failed (default 500)
  --env, --var, --var-from-env, --env-file, --timeout, --insecure,
  --allow-files, --allow-aws-profiles
                        as for send
  --cacert, --client-cert, --client-key, --client-cert-pass-env, --proxy,
  --noproxy             as for run
  --reporter <format>   text or json (default text)
  --max-p95 <time>      exit 1 when the 95th percentile latency is higher
  --max-error-rate <p>  exit 1 when more than p percent fail, for example 1%
                        Exit 1 also follows an interrupt and a run in which no
                        request succeeded. Pre-request scripts and checks are
                        not part of a load test; cookies are not shared.

mcp
  Serve a workspace to a coding agent over the Model Context Protocol on
  stdin and stdout. Variable values never leave the process.

  --workspace <folder>  workspace folder (default: the current folder)
  --env, --allow-protected, --var, --var-from-env, --env-file, --secrets,
  --secrets-env-file, --timeout, --insecure as for run
  --allow-kerberos      let the agent use the Kerberos ticket of your own session for
                        Negotiate auth (off by default)
  --cacert, --client-cert, --client-key, --client-cert-pass-env, --proxy,
  --noproxy             as for run
  --oauth-token-env, --oauth-refresh-token-env
                        as for run
  --allow-host <host>   let the agent call this host as well (repeatable): a
                        host name, an IP address, a CIDR range such as
                        10.0.0.0/24, a pattern such as *.internal.example, or
                        * for any. Without it the agent reaches only localhost,
                        the hosts of requests a person wrote and the hosts
                        allowed in the app or with gostman hosts allow
  --block-private       refuse requests to private and loopback addresses
  --expose-tag <tag>    offer each request with this tag as a tool of its own,
                        its {{variables}} as parameters (repeatable)
  --listen <port>       serve over Streamable HTTP at 127.0.0.1:<port>/mcp
                        instead of stdin and stdout; clients send the bearer
                        token printed at start (or GOSTMAN_MCP_TOKEN)
  --session <name>      name this session in the change journal (default: the
                        GOSTMAN_SESSION variable, else agent- and four random
                        characters)
  --keep-responses      keep every response the agent gets for the desktop
                        app, which lists it in History with the session name
                        as its source; as for run, they never go into the
                        workspace folder the agent works in

changes
  List what agents saved in a workspace folder (default: the current folder),
  oldest first, from .gostman/changes.jsonl: when, which session, and which
  request or environment.

  --since <duration>    how far back, such as 5m or 2h (default 1h)
  --mine                only the changes of --session
  --session <name>      the session --mine means (default: GOSTMAN_SESSION)
  --json                print the changes and their summary lines as JSON

hosts
  List the hosts a running gostman mcp refused to an agent and the hosts you
  allowed for a workspace folder (default: the current folder). Allowed hosts
  are kept in the Gostman data folder, not in the workspace, so an agent that
  edits workspace files cannot add one, and a running gostman mcp picks them up
  without a restart. allow asks you to confirm and needs a terminal; revoke
  takes a host back.

tui
  Open a workspace in the terminal: browse the requests, edit them, send them
  and read the responses, and see the Git state of the folder (stage, commit,
  fetch, pull, push, switch branches). Works on a Gostman workspace folder, a
  Bruno or OpenCollection folder (bruno.json or opencollection.yml) and an
  export file. Only a Gostman workspace folder can be edited; the others are
  read-only. Needs a terminal on input and output; press ? in the app for the
  keys. The folder defaults to the current folder.

  --env <name>          environment to start with (default: the first one)
  --trust               let the Git tab stage, commit and sync; without it Git is
                        read-only, as in an untrusted folder in the app
  --theme <name>        colour theme: gostman, catppuccin-mocha, dracula, nord,
                        gruvbox-dark, tokyo-night or mono (also GOSTMAN_THEME;
                        NO_COLOR starts mono); T switches theme in the app
  --var, --var-from-env, --allow-protected, --allow-files,
  --allow-aws-profiles, --secrets, --secrets-env-file
                        as for run
  --cacert, --client-cert, --client-key, --client-cert-pass-env, --proxy,
  --noproxy, --resolve, -4, -6
                        as for run

mock
  Serve the saved examples of a workspace on 127.0.0.1, one route per request,
  and print each request as it arrives. A request picks another example of its
  route with the x-mock-response-name or x-mock-response-code header.

  --env <name>          environment for {{variables}} in URLs; a variable in
                        the path matches any value
  --openapi <file|url>  also serve the operations of an OpenAPI or Swagger
                        spec: paths, status codes, headers and example bodies
                        (alone, it serves only the spec)
  --port <number>       port to listen on (default 4010)
  --delay <ms>          wait before every answer
  --delay-max <ms>      with --delay, wait a random time between the two
  --error-rate <pct>    answer this percentage of requests with an error
  --error-status <code> status of those errors (default 500)
  --cors                answer browsers only for localhost origins (any port,
                        127.0.0.1 and [::1] too); other origins get no CORS headers
  --cors-origin <url>   also allow this exact origin, e.g. https://app.example.com
                        (repeatable; implies --cors)
  --log                 also print each request's headers and body;
                        credential headers and query values show as ***

  Rules, per-route options and an imported spec saved by the desktop app
  are read from .gostman/mock.yaml in the workspace folder.

docs
  Write the collection as one self-contained HTML page: every request with its
  parameters, headers, body, a curl example and its saved examples. Variables
  stay as {{name}} and literal credentials are replaced with <redacted>.

  --output <file>       write the page to this file (default: stdout)
  --title <text>        page title (default: API documentation)
  --no-examples         leave out the saved example responses
  --playground          add a "Try it" panel to each request that sends it from the
                        reader's browser; secrets are left empty for the reader
  --logo <file>         show a png, jpg, gif, webp or svg logo (up to 300 KB) above the title
  --accent <#hex>       colour of links and focus rings
  --versions v1,v2      build one page per Git tag, branch or commit of the workspace
                        repository, read with git archive so the working tree is not
                        touched; --output names a folder that gets one folder per
                        version, a version switcher on every page and an index.html
                        that opens the last one
  --all-tags            build one page per tag, oldest first

capture
  Forward every request sent to 127.0.0.1 on to one API and print each
  exchange. Point the app at the local address instead of the API; nothing is
  intercepted, so an app whose base URL cannot be changed is not captured.

  --upstream <url>      API to forward to, for example https://api.example.com
  --port <number>       port to listen on (default 4020)
  --workspace <folder>  save each new method and path as a request, with its
                        response as an example, in this workspace
  --folder <name>       top-level workspace folder to save into
                        Authorization, Cookie and Proxy-Authorization request
                        headers are never saved
  --rules <file>        apply capture rules from a YAML file: rewrite headers
                        and bodies, send a path to another host, answer from a
                        file, add delay, errors or resets, limit bandwidth
                        (never read from a workspace on its own: a cloned
                        repository could send traffic elsewhere). Files an
                        answer reads must sit inside the rules file folder
  --har <file>          on exit, write the captured exchanges as a HAR 1.2 file;
                        Authorization, Cookie and Set-Cookie values show as ***

  Rules with breakpoints need the desktop app and are refused here.

relay
  Let the Gostman web app send its requests from this computer instead of the
  hosted relay, so it reaches localhost and private addresses with nobody in
  between. Listens on 127.0.0.1 only and answers only the Gostman web app,
  pages served on localhost and programs on this computer.

  --port <number>       port to listen on (default: a free port)
  --origin <url>        also allow the web app served from this exact origin,
                        e.g. https://gostman.example.com (repeatable)
  --cacert, --client-cert, --client-key, --client-cert-pass-env, --proxy,
  --noproxy             as for run; they apply to every request the web app
                        sends through the relay

serve
  Run your own copy of the Gostman web app: serves a build of the web app
  (npm run build:web writes it to gostman-gui/frontend/dist-web) and the
  request proxy at /api/proxy that the hosted app uses. Browsers send their
  requests through this server, so it reaches what the server reaches. Behind
  a reverse proxy, forward the Host header (with its port) as the browser sent
  it, or set X-Forwarded-Host to it.

  --dir <folder>        the built web app (required; must hold index.html)
  --addr <host:port>    address to listen on (default 127.0.0.1:8080; :8080
                        listens on every network interface)
  --host <name>         a name people reach the server by, such as
                        api-client.example.com (repeatable); localhost and IP
                        addresses always work, any other name is refused
  --allow-private      let the proxy reach localhost and private network
                        addresses, which it refuses by default; for a server
                        inside a private network that only people you trust
                        can reach
                        Responses are limited to 3 MB, requests to 30 seconds.

scan
  Look for credentials typed into a Gostman workspace folder or a Gostman,
  Postman or other supported export: well-known token formats, random-looking
  values in fields named like a credential, and literal passwords or tokens in
  auth settings. Values that are {{variables}} or placeholders are ignored.
  Findings show at most the first 4 characters of a value, never the value.

  --reporter <format>   text or json (default text)
  --fail-on <level>     high, medium or none (default medium): the lowest
                        severity that makes the command exit with status 1
  --skip-examples       leave out saved example responses, which are scanned
                        by default because they can hold real tokens

negative
  Sends altered copies of the saved HTTP requests and reports answers that
  look wrong. It is a basic checker, not a penetration test. Each request
  gets: no credentials and invalid credentials (when it uses auth); a JSON
  body that is truncated, has a field removed, has a field of the wrong type,
  has boundary numbers and long or empty text, or is 1 MB; and SQL, XSS, path
  traversal, header and expression strings in text fields and query
  parameters. Findings: a 2xx where a rejection was expected, a 5xx, a
  timeout, a stack trace or database error in the body, and a payload
  returned unchanged. Only localhost and the hosts named with --allow-host
  are contacted. Exit status: 1 for findings, 2 for wrong input or nothing to
  send, 3 when a request got no response.
  --allow-host <host>   also send to this host (repeatable; a host name, an IP
                        address, a CIDR range or a *.domain pattern)
  --rate <n>            requests per second (default 5)
  --max-requests <n>    stop after n requests (default 300)
  --only <request>      limit to this request name or id (repeatable)
  --folder <name>       limit to a folder
  --env, --allow-protected, --var, --var-from-env, --cacert, --client-cert,
  --client-key, --proxy as for run
  --reporter text|json  how to print the result (default text)
  --fail-on <level>     exit 1 for findings of this severity or higher: low,
                        medium (default), high or none

fuzz
  Reads an OpenAPI 3.x or Swagger 2.0 document, builds inputs for each
  operation from its schemas (valid values, boundary values at minimum,
  maximum, length and item limits, and invalid ones: wrong types, values
  outside an enum, malformed formats, missing required fields), sends them
  and reports 5xx answers, timeouts and responses that break the document's
  response schemas. The same --seed gives the same requests. JSON bodies,
  path, query and header parameters are fuzzed. Only localhost and the hosts
  named with --allow-host are contacted. Exit status: 1 for findings, 2 for
  wrong input or no operation selected, 3 when a request got no response.
  --base-url <url>      server to send to (default: the document's first server)
  --seed <n>            random seed (default 1)
  --max <n>             stop after n requests (default 200)
  --per-operation <n>   inputs per operation, the valid one included (default 25)
  --only <operation>    limit to an operation such as "GET /pets/{id}" (repeatable)
  --timeout <duration>  per request (default 10s)
  --allow-host <host>   also send to this host (repeatable; a host name, an IP
                        address, a CIDR range or a *.domain pattern)
  --rate <n>            requests per second (default 5)
  --reporter text|json, --fail-on <level>, --var, --var-from-env, --cacert,
  --client-cert, --client-key, --proxy as for negative

lint
  Check an OpenAPI 3.x or Swagger 2.0 document (JSON or YAML, a file or an
  http(s) address) against the built-in rules and print the findings.

  --reporter <format>   text, json or junit (default text)
  --fail-on <level>     error, warning or none (default error): the lowest
                        severity that makes the exit status 1
  --config <file>       rule settings; without it .gostman/lint.yaml in the
                        current folder is used when it exists. Under "rules:"
                        give a rule id and error, warning, info or off

diff
  Compare two OpenAPI 3.x or Swagger 2.0 documents (files or http(s)
  addresses) and list the changes as breaking, non-breaking or informational:
  removed paths and operations, new required parameters or properties, type
  and enum changes, response changes and authentication changes.

  --json                print the report as JSON
  --fail-on <level>     breaking, any or none (default none): exit 1 when a
                        breaking change, or any change, was found
  --timeout <duration>  stop the comparison after this long (default 1m0s)

init
  Create an empty workspace in the folder (default: the current folder), or in
  a gostman folder inside it when it already holds other files, and print how
  to register the MCP server with a coding agent. Nothing is overwritten.

  --skill               also write the Gostman skill for coding agents to
                        .claude/skills/gostman/SKILL.md in the current folder
  --ci <provider>       also write a starter pipeline in the current folder:
                        github, gitlab, azure, circleci or bitbucket; an
                        existing file is never overwritten

import
  Create a workspace from an Insomnia, HAR, WSDL, Bruno, Postman, OpenAPI,
  Hoppscotch, Thunder Client, Firecamp, HTTPie, Hurl, RAML, API Blueprint
  or Gostman export, a .http file, curl commands or a folder. Imports add
  data only; scripts and OAuth settings are kept and reported, tokens and
  cookie values are never carried over.

  --format <name>       auto, insomnia, har, wsdl, bruno, postman, openapi,
                        gostman, http, hoppscotch, thunder, firecamp, httpie,
                        hurl, raml, blueprint or curl (default auto: detected
                        from the content)
  --out <folder>        workspace folder to create (required)
  --skip-static         HAR: leave out images, fonts, styles and scripts

export
  Write a workspace as postman (a Collection v2.1 file with the collection
  variables), bruno (a folder of .bru files), openapi (JSON) or openapi-yaml, curl (a shell script;
  credentials become environment variable placeholders, listed at the top),
  har, http (.http files for VS Code REST Client and JetBrains HTTP Client)
  or hurl (one .hurl file per folder).

  --format <name>       postman, bruno, openapi, openapi-yaml, curl, har, http or hurl
  --out <path>          file, or folder when the export has several files
                        (required)
  --include-secrets     write literal credentials; by default passwords, tokens
                        and secret-named headers or variables become {{NAME}}
                        placeholders and re-import as empty variables

Exit codes:
  0  every request and check passed; for a flow, it reached its end (scan,
     lint, load: no threshold reached)
  1  a check, a script or an MCP tool call failed, the run was interrupted, or
     the report or output could not be written (scan, lint, load: a threshold
     was reached)
  2  the command or the input is wrong
  3  a request got no response: it could not be sent, the connection failed
     or timed out (run and send)
`
)

var version = "dev"

func currentVersion() string {
	info, ok := debug.ReadBuildInfo()
	if version != "dev" || !ok || !strings.HasPrefix(info.Main.Version, "v") {
		return version
	}
	return strings.TrimPrefix(info.Main.Version, "v")
}

func main() {
	engine.ProductVersion = currentVersion()
	os.Exit(dispatch(os.Args[1:], os.Stdout, os.Stderr))
}

func misuse(stderr io.Writer, message string) int {
	if message == flag.ErrHelp.Error() {
		return exitHelp
	}
	fmt.Fprintf(stderr, "%s: %s\n%s\n", programName, plainFlagMessage(message), usageHint)
	return exitUsage
}

func plainFlagMessage(message string) string {
	if name, found := strings.CutPrefix(message, "flag provided but not defined: -"); found {
		return fmt.Sprintf("unknown flag %s", flagName(name))
	}
	if name, found := strings.CutPrefix(message, "flag needs an argument: -"); found {
		return fmt.Sprintf("%s needs a value", flagName(name))
	}
	rest, found := strings.CutPrefix(message, "invalid value ")
	value, flagPart, split := strings.Cut(rest, " for flag -")
	name, reason, named := strings.Cut(flagPart, ":")
	if !found || !split || !named {
		return message
	}
	plain := fmt.Sprintf("%s is not a valid value for %s", value, flagName(name))
	if reason = strings.TrimSpace(reason); reason == "" || reason == flagParseError {
		return plain
	}
	return plain + ": " + reason
}

func flagName(name string) string {
	if len(name) == 1 {
		return "-" + name
	}
	return "--" + name
}

func asksForHelp(arguments []string) bool {
	for _, argument := range arguments {
		if argument == "--" {
			return false
		}
		if !strings.HasPrefix(argument, "-") {
			continue
		}
		name, _, _ := strings.Cut(strings.TrimPrefix(strings.TrimPrefix(argument, "-"), "-"), "=")
		if name == "h" || name == "help" {
			return true
		}
	}
	return false
}

func interruptContext() (context.Context, func()) {
	ctx, release := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	context.AfterFunc(ctx, release)
	return ctx, release
}

func dispatch(arguments []string, stdout, stderr *os.File) int {
	if len(arguments) == 0 {
		return misuse(stderr, "name a command")
	}
	code := route(arguments, stdout, stderr)
	if code != exitHelp {
		return code
	}
	fmt.Fprint(stdout, helpFor(arguments[0]))
	return exitPassed
}

func route(arguments []string, stdout, stderr *os.File) int {
	switch arguments[0] {
	case "run":
		return runCommand(arguments[1:], stdout, stderr)
	case "send":
		return sendCommand(arguments[1:], stdout, stderr)
	case "flow":
		return flowCommand(arguments[1:], stdout, stderr)
	case "history":
		return historyCommand(arguments[1:], stdout, stderr)
	case "load":
		return loadCommand(arguments[1:], stdout, stderr)
	case "mcp":
		return mcpCommand(arguments[1:], stdout, stderr)
	case "changes":
		return changesCommand(arguments[1:], stdout, stderr)
	case "hosts":
		return hostsCommand(arguments[1:], stdout, stderr)
	case "mock":
		return mockCommand(arguments[1:], stdout, stderr)
	case "tui":
		return tuiCommand(arguments[1:], stdout, stderr)
	case "docs":
		return docsCommand(arguments[1:], stdout, stderr)
	case "capture":
		return captureCommand(arguments[1:], stdout, stderr)
	case "relay":
		return relayCommand(arguments[1:], stdout, stderr)
	case "serve":
		return serveCommand(arguments[1:], stdout, stderr)
	case "scan":
		return scanCommand(arguments[1:], stdout, stderr)
	case "fuzz":
		return fuzzCommand(arguments[1:], stdout, stderr)
	case "negative":
		return negativeCommand(arguments[1:], stdout, stderr)
	case "lint":
		return lintCommand(arguments[1:], stdout, stderr)
	case "diff":
		return diffCommand(arguments[1:], stdout, stderr)
	case "import":
		return importCommand(arguments[1:], stdout, stderr)
	case "export":
		return exportCommand(arguments[1:], stdout, stderr)
	case "init":
		return initCommand(arguments[1:], stdout, stderr)
	case "version", "--version":
		if asksForHelp(arguments[1:]) {
			return exitHelp
		}
		fmt.Fprintln(stdout, currentVersion())
		if notice := versioncheck.OwnNotice(currentVersion()); notice != "" {
			fmt.Fprintf(stderr, "%s: %s\n", programName, notice)
		}
		return exitPassed
	case "help", "--help", "-h":
		fmt.Fprint(stdout, helpFor(strings.Join(arguments[1:min(len(arguments), 2)], "")))
		return exitPassed
	default:
		return misuse(stderr, fmt.Sprintf("unknown command %q", arguments[0]))
	}
}
