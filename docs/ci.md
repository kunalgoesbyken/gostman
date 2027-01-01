# Gostman in CI

`gostman run` sends every request of a workspace folder or export with its scripts, checks, extraction rules, cookies and OAuth 2 tokens. It needs no runtime, only the single binary.

The [VS Code extension](vscode.md) runs the same command from the editor, so a local run matches CI.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | every request and check passed |
| 1 | a check, a script or an MCP tool call failed, a response stopped arriving before its body ended, the run was interrupted, or the report or output could not be written |
| 2 | the command or the input is wrong |
| 3 | a request got no response: it could not be sent, or the connection failed or timed out before the server answered |

A run with both kinds of failure exits 3. If the report or output cannot be written, the command prints the error and exits 1, or keeps the higher code the run itself earned.

A 4xx or 5xx status alone is not a failure. Add a check such as `res.status equals 200` to the request.

A run that passes can still have checked little, so its summary says what it did not check: how many requests had no checks, how many of those got a 4xx or 5xx, and how many used a variable that nothing defines. A run that sent no request prints `warning: no request ran`. None of this changes the exit code unless you ask for it with [`--strict`](#strict-runs).

### Strict runs

`--strict` exits 1 when a run passed but left one of these unchecked, and prints one line for each:

- a request used an undefined variable (`{{userId}} is not defined`);
- a request got a 4xx or 5xx status and has no checks;
- a request file has an unknown `method`, `bodyType` or auth `type` (a typo such as `bearr` sends no credentials) or writes a field twice (what a careless merge leaves; the last one wins);
- no request ran.

A request that has no checks and got a 2xx or 3xx status is only counted. The starter pipelines from `gostman init --ci` use `--strict`, and so does the GitHub action with `strict: true`. Without the flag the exit codes are as in the table above.

## When a run fails

The text report ends with a `Failed` list: each failed request with its file, the status, why it failed, and up to 200 characters of the answer the server sent, so a `401 {"error":"bad credentials"}` is readable in the job log. In that excerpt, fields with names like `token` or `password` in a JSON, XML or form answer and the secret variables of the run are always masked, also without `--redact`, and an answer that claims to be JSON but cannot be read is left out. Any other text is shown as the server sent it, so a server that puts a secret Gostman does not know inside an error message prints it in the log too. The same lines are in the JUnit failure messages and in the Markdown report; the JSON report has them as `response` and `file`. `Env` in the summary names the environment that ran, and when you did not pass `--env`, a note says that the first one was used.

A variable that nothing defines is named in every format, with the way to give it. A secret of the environment has no value in the files, so the message says `{{password}} is a secret and its value is not saved in the workspace; pass it with --var-from-env password`. A `{{process.env.NAME}}` names `--var-from-env NAME`.

### Flaky requests

`--retry 2` sends a request that fails up to two more times, pausing a little longer each time, and keeps the last answer. The report says so: `passed on attempt 3` or `failed after 3 attempts`, and the summary counts the requests that needed a retry. A request that never got to send (an undefined variable, a script that skips it) is not retried. Retrying sends the request again, so use it for requests that are safe to repeat. `--retry` takes 0 to 10 and does not apply to a flow, which has retries of its own.

![A failing run in the terminal: Get one todo returned 200 OK but one of its three checks failed, the summary shows 1 failed request and the exit code is 1](../screenshots/term-run-failing.webp)

## Secrets

Keep secrets out of the collection. Map them to variables from the job environment:

```bash
gostman run api --env CI --var-from-env API_TOKEN
```

`--var-from-env API_TOKEN` fills `{{API_TOKEN}}` and `{{process.env.API_TOKEN}}`, so a collection that reads its secrets as `{{process.env.NAME}}` runs in CI too. Only the names you pass are read. The values are secret.

When the `CI` variable (or `GITHUB_ACTIONS`, `GITLAB_CI`, `TF_BUILD`, `CIRCLECI`, `BITBUCKET_BUILD_NUMBER`, `BUILDKITE`, `JENKINS_URL` or `TEAMCITY_VERSION`) is set, `gostman run` redacts as if you had passed `--redact`, so a failing check does not print a live token into a log that many people can read; a note on standard error says so. `--redact=false` shows the values again.

`--redact` replaces the secret values in the report with `{{name}}`: variables marked secret or with a sensitive name (such as `token`, `password` or `api_key`), values from a secret manager, `--var-from-env` and `--env-file`, OAuth 2 tokens, credentials and cookies. Ordinary values such as `baseUrl` stay readable, so the URL each request was sent to shows in every report. A value passed with `--var` is not treated as secret. HTML reports include each request and response body, and so does a JSON report written in the same run as an HTML one, so redact before sharing them, and remember that a body can hold other private data that is not a variable.

### Passing a value between commands

Requests that depend on each other belong in one `gostman run`, where a login's token reaches the next request without ever being printed. When a script needs the value itself, `gostman send` prints it only with `--reveal`:

```bash
TOKEN=$(gostman send --workspace api Login --select '$.token' --var-from-env PASSWORD --reveal)
echo "::add-mask::$TOKEN"
```

`--reveal` prints secrets in plain text, so mask the value in the job log (as above on GitHub Actions) and never echo it. Without `--reveal` the output shows `{{token}}`.

## Reports

| Flag | Result |
| --- | --- |
| `--reporter text` | readable summary on stdout (default) |
| `--reporter junit --output report.xml` | JUnit XML for test dashboards; each request is a test suite whose `system-out` starts with the method and the URL as sent |
| `--reporter json --output report.json` | machine-readable results; each result has the URL as written (`url`) and as sent (`resolvedUrl`, secrets shown as `{{name}}`) |
| `--reporter html --output report.html` | one self-contained page, with a filter for failures |
| `--reporter markdown --output summary.md` | the counts and every failed check as Markdown, for a job summary or a pull request comment |

With `--output`, the report goes to the file and the text summary is still printed.

To write several reports in one run, repeat `--reporter` as `format:file`:

```bash
gostman run api --reporter text --reporter junit:report.xml --reporter html:report.html
```

At most one reporter can go without a file, and it prints to stdout. When every report goes to a file, the text summary is printed.

![One run writing a text summary to the terminal, a JUnit file and an HTML report](../screenshots/term-reports.webp)

## Contract checks

`--contract` checks every response against an OpenAPI spec, so a changed status code, a new content type or a field that became `null` fails the job even when no assertion covers it:

```bash
gostman run api --env CI --contract openapi.yaml --reporter junit:report.xml
```

Contract checks appear with the other checks in every report format; in JUnit XML each check is a test case. See [Contract checks](import-export-and-specs.md#contract-checks) for what is compared.

## Proxies and certificates

Behind a corporate proxy or in front of an API that needs a client certificate, pass the files to `run`, `send` or `load`:

```bash
gostman run api --cacert corp-ca.pem --client-cert client.pem --client-key client-key.pem \
  --proxy http://proxy.corp.example:3128 --noproxy localhost,*.internal.example.com
```

| Flag | Effect |
| --- | --- |
| `--cacert <file>` | trusts the PEM or DER certificates in the file as well as the system's (repeatable) |
| `--client-cert <file> --client-key <file>` | presents this PEM certificate to every host |
| `--client-cert <file>` | presents a PFX/P12 file, or a PEM file that holds the key, to every host |
| `--client-cert <host>=<cert>,<key>` or `<host>=<file.p12>` | presents it to that host only; `*.example.com` covers subdomains (repeatable) |
| `--client-cert-pass-env <NAME>` | reads the passphrase of encrypted keys and PFX/P12 files from this environment variable |
| `--proxy <url>` | sends every request through this `http`, `https`, `socks5` or `socks5h` proxy, or `pac:<address>`, `system`, `none`; it wins over a proxy set on a request or folder |
| `--noproxy <hosts>` | comma-separated hosts that skip `--proxy` |

Without `--proxy`, the `HTTPS_PROXY`, `HTTP_PROXY` and `NO_PROXY` variables of the job are used. gRPC, OAuth 2 token requests and `sendRequest` in scripts go through the same proxy and certificates. A workspace's `network` section in `gostman.yaml` applies too, and the flags win over it. Write certificates from CI secrets to files at the start of the job, keep the passphrase in a secret variable, and pass its name: `--client-cert client.p12 --client-cert-pass-env CLIENT_CERT_PASSPHRASE`. A missing file, a file that is not a certificate, or a wrong or missing passphrase exits 2 before anything is sent.

## GitHub Actions

The composite action at the root of this repository installs the CLI and runs a collection.

```yaml
name: API tests
on: [push, pull_request]

jobs:
  api:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: kunalgoesbyken/gostman@main
        with:
          collection: api
          environment: CI
          reporter: junit
          output: report.xml
          extra-args: --var-from-env API_TOKEN
        env:
          API_TOKEN: ${{ secrets.API_TOKEN }}
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: gostman-report
          path: report.xml
```

If the environment you run against is marked **Protected** in the app, the command refuses it; add `--allow-protected` to `extra-args` (or to the `gostman` command) once you have decided that the pipeline may send to it. See [Protected environments](cli.md#protected-environments).

Pin the action to a release tag or a commit once you depend on it; the action installs the latest release unless you set `version`. Inputs: `collection`, `version`, `environment`, `folder`, `data`, `reporter`, `output`, `redact` (on; `false` shows secret values), `bail`, `strict`, `extra-args`, `summary`, `comment`, `github-token`. Outputs: `exit-code`, `report`. The step fails when the exit code is not 0, so use `if: always()` on steps that publish the report.

`extra-args` takes the arguments separated by spaces or new lines. Wrap a value that holds spaces in quotes, as in `extra-args: --only "Users/Create user"`; no shell reads the text, so `$(...)`, `;` and `|` in a value stay plain characters. Several arguments, one per line:

```yaml
          extra-args: |
            --only "Users/Create user"
            --var-from-env API_TOKEN
```

### Job summary and pull request comment

The action adds the counts and every failed check to the job summary, so a failure can be read on the run page without opening the log. Set `summary: false` to leave it out.

With `comment: true`, a run on a pull request posts the same results as one comment, with a link to the job log. Later runs edit that comment instead of adding new ones; each combination of workflow, job, collection, environment and folder keeps its own. The job needs permission to write to pull requests:

```yaml
on: pull_request

permissions:
  contents: read
  pull-requests: write

jobs:
  api:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: kunalgoesbyken/gostman@main
        with:
          collection: api
          environment: CI
          comment: true
```

Pull requests from forks get a read-only token, so the comment is skipped with a warning and the job summary still shows the results. Both need gostman 1.14.0 or later; with `version` set to an older release they are skipped. Names, statuses and check messages appear as written, so keep `redact` on, which is the default.

Without the action, install the CLI with the install script, which checks the download against the signed `SHA256SUMS` of the release. `GOSTMAN_INSTALL_DIR=.` puts `gostman` in the current folder, so the later `./gostman` lines work in a job that has no `sudo` and whose `PATH` does not include `~/.local/bin`. Set `GOSTMAN_VERSION=<version>` in front of it to pin a release, as `gostman init --ci` does. The signature is checked only when `openssl` 3 or later is installed (the Alpine recipes add it), and the script says so when it is not.


```yaml
      - run: |
          curl -fsSL -o install.sh https://gostman.com/install.sh
          GOSTMAN_INSTALL_DIR=. sh install.sh
          ./gostman run api --env CI --var-from-env API_TOKEN --reporter junit --output report.xml
        env:
          API_TOKEN: ${{ secrets.API_TOKEN }}
```

## Run against the mock server

To run the collection without reaching the real API, serve its saved examples with `gostman mock` and point an environment at it. [`examples/todo-api`](../examples/todo-api) has an example for every request and a `Mock` environment whose `baseUrl` is `http://127.0.0.1:4010`:

```yaml
      - run: |
          curl -fsSL -o install.sh https://gostman.com/install.sh
          GOSTMAN_INSTALL_DIR=. sh install.sh
          ./gostman mock examples/todo-api --port 4010 > mock.log 2>&1 &
          curl --silent --fail --retry 20 --retry-connrefused --retry-delay 1 -o /dev/null http://127.0.0.1:4010/todos/1
          ./gostman run examples/todo-api --env Mock --reporter junit --output report.xml
```

- `gostman mock` runs until it is stopped, so `&` starts it in the background. The runner stops it when the job ends.
- The `curl` line waits until the mock answers one of its routes. Without it, the first requests can fail while the mock is still starting.
- The action runs the collection as soon as it has installed the CLI, so this recipe downloads the CLI itself.
- The mock listens on `127.0.0.1` only and refuses other `Host` headers. Start it in the same job as `gostman run`, not in a service container.
- `mock.log` lists every request the mock answered. Upload it with the report when a run fails.

An example can echo what the request sent, as `Create a todo` does with `{{request.body.json.title}}`, so checks that compare against variables and runs with `--data` pass against the mock too. A run against the mock tests the collection, its scripts and its checks, not the API. To test your own service without its dependencies, mock the API it calls, start the service pointed at the mock, then run the collection against the service. Templating and the other mock options are in [Folders, mock server and capture](workspaces-and-mock.md#examples-and-the-mock-server-desktop).

## Scheduled runs and cron

A monitor is a run that repeats, and there are two ways to schedule it.

- **A CI schedule or cron** starts a new `gostman run` each time: a `schedule` trigger in GitHub Actions, a scheduled pipeline in GitLab, or a crontab line. Each run is a clean process, the CI system keeps the logs and shows failures, and nothing has to stay running. This suits checks every 5 to 60 minutes and anything that must run when your own machine is off.
- **`--every`** keeps one process running and repeats the run, with a one-line result each time, a [run history](cli.md#scheduled-runs) and an optional webhook message. It suits a server, a container or a terminal on a machine that stays on, and intervals down to a second.

```bash
gostman run orders-api --env Production --every 5m --notify-env SLACK_WEBHOOK
```

The desktop and web apps have a [Monitors dialog](runner-load-and-scan.md#monitors) that does the same while the app or tab is open, with a chart of the history; it is meant for watching a collection during the day, not for checks that must run when your computer is off.

Run it under whatever restarts it, such as a systemd unit or `docker run --restart unless-stopped`. For cron, a crontab line such as `*/15 * * * * gostman run /srv/orders-api --env Production --var-from-env API_TOKEN --record --notify-env SLACK_WEBHOOK` runs it every fifteen minutes and saves each run to the history; with cron, `--notify` sends a message for every failing run, because each run is a new process that does not know the last result. In a CI job, `--record` writes into the checkout of that job, which is discarded unless you upload `.gostman/runs/`.

## GitLab CI

```yaml
api-tests:
  image: alpine:3.20
  before_script:
    - apk add --no-cache curl openssl
    - curl -fsSL -o install.sh https://gostman.com/install.sh
    - GOSTMAN_INSTALL_DIR=. sh install.sh
  script:
    - ./gostman run api --env CI --var-from-env API_TOKEN --reporter junit --output report.xml
  artifacts:
    when: always
    reports:
      junit: report.xml
```

Set `API_TOKEN` as a masked CI/CD variable.

## Catching breaking API changes

`gostman diff` exits 1 on a breaking change when `--fail-on breaking` is set, so a pull request check can compare the spec against the one on the main branch:

```bash
git show origin/main:openapi.yaml > old.yaml
gostman diff old.yaml openapi.yaml --fail-on breaking
```

See [Comparing two OpenAPI specs](cli.md#comparing-two-openapi-specs).

## Azure Pipelines

```yaml
trigger:
  - main

pool:
  vmImage: ubuntu-latest

steps:
  - script: |
      curl -fsSL -o install.sh https://gostman.com/install.sh
      GOSTMAN_INSTALL_DIR=. sh install.sh
    displayName: Install Gostman
  - script: ./gostman run api --env CI --var-from-env API_TOKEN --reporter junit --output report.xml
    displayName: Run collection
    env:
      API_TOKEN: $(API_TOKEN)
  - task: PublishTestResults@2
    condition: always()
    inputs:
      testResultsFormat: JUnit
      testResultsFiles: report.xml
```

Define `API_TOKEN` as a secret pipeline variable and map it in `env`, since Azure does not expose secret variables to scripts otherwise.

## CircleCI

```yaml
version: 2.1

jobs:
  gostman:
    docker:
      - image: cimg/base:stable
    steps:
      - checkout
      - run:
          name: Install Gostman
          command: |
            curl -fsSL -o install.sh https://gostman.com/install.sh
            GOSTMAN_INSTALL_DIR=. sh install.sh
      - run:
          name: Run collection
          command: ./gostman run api --env CI --var-from-env API_TOKEN --reporter junit --output test-results/gostman/report.xml
      - store_test_results:
          path: test-results

workflows:
  api:
    jobs:
      - gostman
```

Add `API_TOKEN` to the project's environment variables.

## Bitbucket Pipelines

```yaml
image: alpine:3.20

pipelines:
  default:
    - step:
        name: Gostman
        script:
          - apk add --no-cache curl openssl
          - curl -fsSL -o install.sh https://gostman.com/install.sh
          - GOSTMAN_INSTALL_DIR=. sh install.sh
          - ./gostman run api --env CI --var-from-env API_TOKEN --reporter junit --output test-results/report.xml
```

Add `API_TOKEN` as a secured repository variable. Bitbucket reads JUnit files under `test-results` as test reports.

## Makefile

```make
GOSTMAN ?= ./gostman

gostman:
	curl -fsSL -o install.sh https://gostman.com/install.sh
	GOSTMAN_INSTALL_DIR=. sh install.sh

api-test: gostman
	$(GOSTMAN) run api --env CI --var-from-env API_TOKEN --reporter junit --output report.xml

api-lint:
	$(GOSTMAN) lint openapi.yaml

api-scan:
	$(GOSTMAN) scan api
```

## Starter pipelines and pre-commit

`gostman init api --ci github|gitlab|azure|circleci|bitbucket` creates the workspace (as `gostman init` does) and writes a starter pipeline for that service in the current folder, running the workspace with a JUnit report, with `--redact` and `--strict`; the GitHub one also comments on pull requests, and uses the action at the release tag of the Gostman you ran (for example `@v1.37.0`) with `version` set to the same release, so a later push to `main` cannot change your CI. A development build uses `@main` and the latest release. The files are `.github/workflows/gostman.yml`, `.gitlab-ci.yml`, `azure-pipelines.yml`, `.circleci/config.yml` and `bitbucket-pipelines.yml`. A file that already exists is left as it is and the command says so.

The repository root has a [pre-commit](https://pre-commit.com) configuration for the hooks `gostman-lint`, `gostman-scan` and `gostman-run`. They call the `gostman` binary on your `PATH`, so install the CLI first.

```yaml
repos:
  - repo: https://github.com/kunalgoesbyken/gostman
    rev: main
    hooks:
      - id: gostman-lint
      - id: gostman-scan
        args: [api]
```

Pin `rev` to a release tag. `gostman-lint` runs on files named like `openapi.yaml` or `swagger.json`, `gostman-scan` and `gostman-run` take the workspace folder in `args`, and `gostman-run` sends real requests, so use it on a `pre-push` stage rather than at every commit.

## Jenkins

```groovy
pipeline {
  agent any
  environment {
    API_TOKEN = credentials('api-token')
  }
  stages {
    stage('API tests') {
      steps {
        sh '''
          curl -fsSL -o install.sh https://gostman.com/install.sh
          GOSTMAN_INSTALL_DIR=. sh install.sh
          ./gostman run api --env CI --var-from-env API_TOKEN --reporter junit --output report.xml
        '''
      }
    }
  }
  post {
    always {
      junit 'report.xml'
    }
  }
}
```

A non-zero exit code fails the stage, and `post { always }` still publishes the results.

## Docker

New releases publish `ghcr.io/kunalgoesbyken/gostman` for `linux/amd64` and `linux/arm64`, tagged with the version and `latest`; pin the version tag in pipelines. It holds a static `gostman` in a distroless image that runs as a non-root user. No secrets are baked in.

```bash
docker run --rm -v "$PWD:/workspace" -e API_TOKEN ghcr.io/kunalgoesbyken/gostman run api --env CI --var-from-env API_TOKEN
```

The `Dockerfile` at the root of the repository builds the same image with `docker build -t gostman .`. `gostman version` then prints `dev`; add `--build-arg VERSION=<version>` to set it.

The container works in `/workspace`. The mounted folder must be readable by the image user (uid 65532), and writable if reports are written there. The image has no shell, so pass the arguments to `gostman` directly, as `docker run` does above. It cannot be the job image of a GitLab CI job, because GitLab runs `script:` lines in a shell; use the [GitLab CI](#gitlab-ci) recipe there.
