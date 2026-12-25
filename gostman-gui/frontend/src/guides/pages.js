import { docPath } from "../docs/manifest.js"
import { REPOSITORY, RELEASES_URL, SITE_HOST, WEB_APP_ADDRESS } from "../lib/siteLinks.js"
import { GO_INSTALL_COMMAND, HOMEBREW_CLI_COMMAND, INSTALL_PS1_COMMAND, INSTALL_SH_COMMAND, SCOOP_BUCKET_COMMAND, SCOOP_CLI_COMMAND, TUI_COMMAND } from "../lib/storage/cliInstall.js"

const POSTMAN_SCRIPTS_ON_IMPORT = "Common pm.* script calls are rewritten to Gostman's script API on import, and the import summary lists the lines that need rewriting by hand."

const WEB_APP_REACH = "The web app sends requests through a hosted proxy, which cannot reach localhost or private addresses. For local servers, use the desktop app or run gostman relay on your computer."

const sameCollectionSection = (...notes) => ({
  heading: "One tool for every protocol",
  paragraphs: ["The request is saved in the same collection as your REST calls, with the same variables, environments and auth, and runs in the collection runner and in gostman run.", ...notes],
})

const included = (text) => ({ state: "included", text })
const partial = (text) => ({ state: "partial", text })
const excluded = (text) => ({ state: "excluded", text })

const GOSTMAN = { id: "gostman", name: "Gostman" }
const POSTMAN = { id: "postman", name: "Postman" }
const HOPPSCOTCH = { id: "hoppscotch", name: "Hoppscotch" }

const POSTMAN_WEB = partial("Web app needs sign-in")
const POSTMAN_ACCOUNT = partial("Collections need an account")
const POSTMAN_SOURCE = excluded("Not open source")
const POSTMAN_GIT = included("Native Git, on Free")
const GOSTMAN_WEB = included("Yes, no sign-in")
const GOSTMAN_DESKTOP = included("Windows, macOS and Linux")
const GOSTMAN_ACCOUNT = included("No accounts at all")
const GOSTMAN_SOURCE = included("MIT")
const GOSTMAN_GIT = included("One YAML file per request")
const GOSTMAN_CI = included("gostman run, JUnit reports")

const comparisonOf = (tool, products, rows, checked = "November 2026") => ({
  heading: `How Gostman compares with other ${tool} clients`,
  checked,
  products: [GOSTMAN, ...products],
  rows,
})

const TERMINAL_CODE = ["# macOS, Linux", INSTALL_SH_COMMAND, "# Windows, in PowerShell", INSTALL_PS1_COMMAND, "# then, in a folder with a collection", TUI_COMMAND].join("\n")

const TUI_DOCS_LINK = { label: "gostman tui in the docs", href: `${docPath("cli")}#gostman-tui` }

const TERMINAL_UI_ITEMS = [
  "A tree of requests, the selected request, and the response with Body, Headers and Info tabs",
  "Edit a request and save it back to its YAML file, in a Gostman workspace folder",
  "Send with enter, cancel with esc, and switch environment with one key",
  "A command palette (ctrl+p) and a filter (/) to find any request, environment or action as you type",
  "Run a whole folder with R and watch each request pass or fail its checks as the results arrive",
  "Search a response, filter JSON with a path such as .items[].id, copy the body, or save it to a file",
  "Copy any request as a curl command, open a body in $EDITOR, and look back through this session's history",
  "Mouse support and seven colour themes, including a no-colour theme for NO_COLOR",
  "A Git tab to stage, discard, commit, fetch, pull and push; it is read-only until you start with --trust",
  "Bruno and OpenCollection folders and export files open read-only",
]

const TERMINAL_UI_SHOT = { file: "screenshots/term-tui.webp", alt: "gostman tui showing a tree of requests, the List todos request and its 200 OK response with 3 of 3 checks passed and coloured JSON" }
const TERMINAL_UI_GIT_SHOT = { file: "screenshots/term-tui-git.webp", alt: "The Git tab of gostman tui with one changed request file and its URL change shown beside it" }

const terminalUiSection = (shot) => ({ heading: "In the terminal", items: TERMINAL_UI_ITEMS, shot })

const TERMINAL_INSTALL_SECTION = {
  heading: "Install only the terminal UI",
  paragraphs: [
    "gostman tui is part of the gostman command line, so you do not need the desktop app. Install the command line, then run gostman tui in a folder that holds a collection.",
  ],
  items: [
    `Homebrew, on macOS and on Linux with an Intel or AMD processor: ${HOMEBREW_CLI_COMMAND}`,
    `Scoop, on Windows: ${SCOOP_BUCKET_COMMAND}, then ${SCOOP_CLI_COMMAND}`,
    `Install script, on macOS and Linux: ${INSTALL_SH_COMMAND}`,
    `Install script, on Windows in PowerShell: ${INSTALL_PS1_COMMAND}`,
    `With Go installed: ${GO_INSTALL_COMMAND}`,
    "Or download a gostman-cli archive from the releases page, which holds a single gostman binary",
  ],
  links: [TUI_DOCS_LINK, { label: "Releases", href: RELEASES_URL, brand: "github" }],
}

const WHAT_GOSTMAN_ADDS = [
  "A desktop app and a web app that open the same collection, with no account",
  "gostman run for CI, with exit codes and JUnit, JSON and HTML reports",
  "Assertions and scripts on every request, and a collection runner with data files",
  "A local mock server, traffic capture, a load test and a secret scanner",
  "An MCP server, so a coding agent can use the same collection",
]

const TERMINAL_FAQ_YAML = { question: "Does Gostman keep requests as YAML files?", answer: "Yes. A collection is a folder with one YAML file per request, so you commit it with your code and review changes in a pull request." }
const TERMINAL_FAQ_DESKTOP = { question: "Does it need a graphical desktop?", answer: "No. gostman tui runs in any interactive terminal. It exits with status 2 when its input or output is redirected, for example in a script." }
const terminalFaqFree = (other) => ({ question: "Is it free?", answer: `Yes. Gostman is open source under the MIT licence, with no account and no paid tier. ${other}` })
const TERMINAL_FAQ_INSTALL = { question: "Do I need the desktop app to use gostman tui?", answer: `No. Install only the command line, for example with ${HOMEBREW_CLI_COMMAND} on macOS or Linux, or ${SCOOP_CLI_COMMAND} on Windows after adding the Gostman bucket. gostman tui is part of that one binary.` }

export const guidePages = [
  {
    path: "postman-alternative",
    title: "A Postman alternative with no account | Gostman",
    description: "Gostman is a free, open source API client for REST, GraphQL, gRPC and WebSocket. No account, collections are YAML files you can commit, and it runs in the browser or as a desktop app.",
    heading: "A Postman alternative with no account",
    intro: "Gostman is a free, open source API client for REST, GraphQL, gRPC and WebSocket. It runs in the browser and as a desktop app, needs no account, and keeps collections as plain YAML files you can commit next to your code.",
    sections: [
      {
        heading: "What is included without signing in",
        items: [
          "Collections as one YAML file per request in a folder, with a Git panel on the desktop",
          "Assertions, pre-request and post-response scripts, and a collection runner with CSV or JSON data files",
          "HTML, JUnit and JSON reports, and a command line for CI",
          "A local mock server and traffic capture",
          "An MCP server so a coding agent can use the same collection",
        ],
      },
      {
        heading: "Moving over from Postman",
        brands: ["postman", "openapi", "insomnia", "bruno"],
        paragraphs: [
          "Import a Postman collection, or OpenAPI, Insomnia, HAR, WSDL, Bruno, .http files and curl. Collections export back to Postman, OpenAPI, HAR, Bruno, .http files and Markdown.",
          POSTMAN_SCRIPTS_ON_IMPORT,
        ],
      },
      {
        heading: "What Gostman does not do",
        items: [
          "No hosted collaboration, single sign-on or cloud monitors, because there are no accounts",
          "Builds are not code-signed yet, so Windows and macOS ask for confirmation the first time",
          "The browser version relays requests through a hosted proxy that cannot reach localhost; for local APIs, run gostman relay on your computer or use the desktop app",
        ],
      },
      {
        heading: "Prices and plans",
        paragraphs: ["Postman, Bruno and Insomnia change their plans, so check their own pricing pages before you decide."],
        links: [
          { label: "Postman pricing", href: "https://www.postman.com/pricing/", brand: "postman" },
          { label: "Bruno pricing", href: "https://www.usebruno.com/pricing", brand: "bruno" },
          { label: "Insomnia pricing", href: "https://insomnia.rest/pricing", brand: "insomnia" },
        ],
      },
    ],
    faq: {
      heading: "Questions about switching from Postman",
      entries: [
        { question: "Can I use Postman without an account?", answer: "Only in part. The lightweight API Client in Postman's desktop app sends requests without an account, but saving to collections and using environments and variables need a workspace, and so an account. Gostman needs no account for any of it, in the browser or on the desktop." },
        { question: "Is there a free Postman alternative with no account and a CLI for CI?", answer: "Yes. Gostman needs no account, and gostman run runs a collection in CI from one binary, with JUnit, JSON or HTML reports and a non-zero exit code when a check fails. There is a GitHub Action and a Docker image." },
        { question: "Does it work both in the browser and as a desktop app?", answer: `Yes. The web app at ${WEB_APP_ADDRESS} needs no install or sign-in, and the desktop app runs on Windows, macOS and Linux. The web app relays requests through a hosted proxy, so for localhost use the desktop app or gostman relay.` },
        { question: "Can I import my Postman collections and scripts?", answer: `Yes, collections, environments and globals, in the app or with gostman import. ${POSTMAN_SCRIPTS_ON_IMPORT}` },
        { question: "Where are my collections stored?", answer: "On your computer. A folder workspace keeps one YAML file per request, so you can commit it next to your code. The web app keeps its data in your browser. There is no Gostman cloud and no account, so collections are never synced anywhere you did not choose." },
        { question: "Is it really free?", answer: "Yes. Gostman is MIT licensed, with no account, no paid tier and no licence key, so every feature in the docs is in the download." },
      ],
    },
    links: [
      { label: "Coming from Postman", href: docPath("coming-from-postman") },
      { label: "Gostman vs Postman", href: docPath("gostman-vs-postman") },
      { label: "Bruno alternative", href: "/bruno-alternative" },
      { label: "Insomnia alternative", href: "/insomnia-alternative" },
      { label: "Open a Postman collection without an account", href: "/postman-without-account" },
      { label: "Test an API online", href: "/online-api-tester" },
    ],
  },
  {
    path: "api-tests-in-ci",
    title: "Run API tests in CI: a Newman alternative | Gostman",
    description: "gostman run sends every request in a collection with its scripts and checks, prints what failed, writes JUnit, JSON or HTML reports and exits non-zero so the pipeline stops. A Newman alternative in one binary, with no Node.js.",
    heading: "Run API tests in CI from a collection",
    intro: "The same collection you use in the app runs in a pipeline with one command. gostman run sends every request of a folder or export with its scripts, checks, extraction rules, cookies and OAuth 2 tokens, and needs only the single binary.",
    code: "gostman run orders-api --env CI --var-from-env API_TOKEN --reporter junit --output report.xml",
    sections: [
      {
        heading: "What the run gives you",
        brands: ["github-actions", "docker", "gitlab"],
        items: [
          "Exit code 0 when every request and check passed, 1 when a check failed, 2 when the command or input is wrong and 3 when a request got no response",
          "Text, JSON, JUnit and HTML reports",
          "Data-driven runs from a CSV or JSON file, and parallel runs",
          "Secrets passed from the job environment, with --redact to keep values out of reports",
          "A GitHub Action and a Docker image, with recipes for GitLab CI and Jenkins",
        ],
      },
      {
        heading: "Starting from a Postman collection",
        paragraphs: ["If you run Postman collections with Newman today, import the collection in the app, save it to a folder, and point gostman run at that folder. The pipeline then needs only the gostman binary, not Node.js and npm.", POSTMAN_SCRIPTS_ON_IMPORT],
      },
    ],
    faq: {
      heading: "Questions about API tests in CI",
      entries: [
        { question: "Is there a Newman alternative that doesn't need Node.js?", answer: `Yes. gostman run is a single binary with no Node.js or npm. It runs a collection with its scripts and checks, and there is a GitHub Action (${REPOSITORY}) and a Docker image (ghcr.io/${REPOSITORY}).` },
        { question: "Can I run my Postman collection with it?", answer: "Yes, after one import: gostman import postman_collection.json --out orders-api writes a folder, and gostman run orders-api runs it. Commit the folder so the pipeline runs the same requests you edit in the app." },
        { question: "Which reports does it write?", answer: "Text in the job log, plus JUnit, JSON or HTML files with --reporter and --output. The GitHub Action can also write a job summary and a pull request comment." },
        { question: "How do I pass API tokens without committing them?", answer: "Keep the token in a CI secret and pass it with --var-from-env API_TOKEN. Add --redact so its value shows as {{API_TOKEN}} in every report." },
        { question: "Which exit codes does gostman run use?", answer: "0 when everything passed, 1 when a check failed, 2 when the command or input is wrong and 3 when a request got no response. A 4xx or 5xx status alone is not a failure, so add a check such as res.status equals 200." },
      ],
    },
    links: [{ label: "CI recipes", href: docPath("ci") }, { label: "Command line reference", href: docPath("cli") }, { label: "Run a collection with a CSV file", href: "/postman-collection-csv" }],
  },
  {
    path: "api-client-mcp-server",
    title: "An API client your coding agent can use over MCP | Gostman",
    description: "gostman mcp lets Claude Code, Codex and Cursor call your API through the collection you already have, with credentials replaced by their variable names in everything the agent reads.",
    heading: "An API client your coding agent can use over MCP",
    intro: "Claude Code, Codex and Cursor can call Gostman through MCP in place of improvised curl commands. They use the collection you already have, so requests, variables and environments are the ones your team reviewed.",
    code: "gostman mcp",
    brands: ["claude", "openai", "cursor"],
    sections: [
      {
        heading: "How secrets are handled",
        items: [
          "Requests use {{name}} placeholders; values are filled in inside Gostman",
          "In everything the agent reads, variable values and credentials are replaced with their names",
          "Agents can reach localhost, hosts your collection already uses and hosts you allow explicitly",
          "Responses are capped and can be narrowed to the fields that matter",
        ],
      },
      {
        heading: "Limits",
        paragraphs: ["This guards against accidental leaks. It does not protect against a server that echoes a secret back in a transformed form."],
      },
    ],
    faq: {
      heading: "Questions about coding agents and secrets",
      entries: [
        { question: "How do I let Claude Code call my APIs without it seeing my API keys?", answer: "Keep the key in a Gostman environment and use {{API_TOKEN}} in the request, then register the server with claude mcp add gostman -- gostman mcp --workspace /path/to/workspace. The agent calls send_request and reads {{API_TOKEN}}, while Gostman fills in the real value only when it sends the request." },
        { question: "Which hosts can the agent reach?", answer: "Only localhost, the hosts your own saved requests use, the hosts you allow with a click in the desktop app and the hosts or patterns you pass with --allow-host. Requests the agent saves or imports do not add their hosts to that list." },
        { question: "Does it work with Cursor and Codex?", answer: "Yes. Any MCP client takes the same gostman mcp command." },
        { question: "Can the agent change my collection?", answer: "It can save new requests and checks, which land as YAML files you review in git diff. A save is refused when the request changed since the agent read it." },
      ],
    },
    links: [{ label: "Use Gostman from a coding agent", href: docPath("agents") }],
  },
  {
    path: "bruno-alternative",
    title: "Bruno alternative: free, Git-friendly API client | Gostman",
    description: "Gostman keeps collections as plain files in Git like Bruno, with every feature free: Git commit and push, data-driven runs, secret managers and reports. Runs your Bruno folder as it is.",
    heading: "A Bruno alternative with every feature free",
    intro: "Bruno and Gostman share an idea: a collection is a folder of plain files that you commit with your code, and neither needs an account. Gostman keeps that workflow and puts everything in the free download, adds a web app, and runs from one binary in CI.",
    code: "gostman run ./my-bruno-collection --env CI",
    brands: ["bruno", "github", "docker"],
    sections: [
      {
        heading: "What Gostman adds",
        items: [
          "Git commit, push, branches, stash and conflict resolution in the desktop app, with no paid plan",
          "Data-driven runs, HTML, JUnit and JSON reports, and secret managers such as Vault, AWS, Azure, Google Cloud, 1Password and Bitwarden, all free",
          "A web app that needs no install and no sign-in",
          "A single gostman binary for CI, with no Node.js runtime",
          "MQTT, Socket.IO and MCP requests next to REST, GraphQL, gRPC, WebSocket, SOAP and Server-Sent Events",
          "A load test, a secret scanner and an MCP server for coding agents",
        ],
      },
      {
        heading: "Moving over from Bruno",
        paragraphs: [
          "gostman run reads a Bruno collection folder directly, so you can try your existing tests before you convert anything. The app imports Bruno folders and exports back to Bruno.",
          "bru.* script calls are rewritten to Gostman's script API on import, and the import summary lists anything that needs a manual change.",
        ],
      },
      {
        heading: "Where Bruno may suit you better",
        items: [
          "Bruno is older, with a larger community and more written about it",
          "Bruno offers paid support and licence management for companies that need them",
        ],
      },
    ],
    faq: {
      heading: "Questions about Bruno and Gostman",
      entries: [
        { question: "Where does Bruno store collections?", answer: "In a folder on your computer. A Bruno collection holds bruno.json, collection.bru, folder.bru files, one .bru file per request, and an environments folder. Because they are plain files, you can commit them with your code." },
        { question: "Where does Gostman store collections?", answer: "Also in a folder you choose, with one YAML file per request and one file per environment, so Git is the sync. The web app keeps its data in your browser, and the desktop app can also keep it in its own data folder." },
        { question: "Can Gostman open my Bruno folder as it is?", answer: "Yes. gostman run reads a Bruno collection folder directly, and the app imports it and exports back to Bruno." },
      ],
    },
    links: [
      { label: "Gostman vs Bruno", href: docPath("gostman-vs-bruno") },
      { label: "Coming from Bruno", href: docPath("coming-from-bruno") },
      { label: "Postman alternative", href: "/postman-alternative" },
      { label: "Insomnia alternative", href: "/insomnia-alternative" },
    ],
  },
  {
    path: "insomnia-alternative",
    title: "Insomnia alternative with no account | Gostman",
    description: "Gostman is an open source Insomnia alternative for REST, GraphQL, gRPC and WebSocket. No account, collections as YAML files in Git, and a free mock server, runner and secret managers.",
    heading: "An Insomnia alternative with no account",
    intro: "Gostman covers the requests you send from Insomnia, REST, GraphQL, gRPC and WebSocket, without an account at any level. Collections are YAML files in a folder you choose, so Git is the sync, and nothing waits behind an Enterprise plan.",
    brands: ["insomnia", "openapi", "github"],
    sections: [
      {
        heading: "What is free in Gostman",
        items: [
          "A local mock server with no monthly request limit, and traffic capture",
          "The collection runner, a load test and a secret scanner",
          "Secret managers: HashiCorp Vault, AWS, Azure, Google Cloud, KeePassXC, 1Password and Bitwarden",
          "A Git panel in the desktop app, with no limit on users",
          "A web app that works without signing in",
        ],
      },
      {
        heading: "Moving over from Insomnia",
        brands: ["insomnia", "postman", "openapi"],
        paragraphs: [
          "Import an Insomnia export, and its environments are scoped to the collection they came from. insomnia.* script calls are rewritten on import, and the import summary lists anything that needs a manual change.",
        ],
      },
      {
        heading: "Where Insomnia may suit you better",
        items: [
          "Designing an API against an OpenAPI spec in the same tool",
          "Live cloud sync with organizations, roles, SSO and SCIM",
          "Teams that already use Kong",
        ],
      },
    ],
    comparison: {
      heading: "Alternatives to Insomnia, side by side",
      checked: "December 2026",
      products: [GOSTMAN, { id: "insomnia", name: "Insomnia" }, { id: "bruno", name: "Bruno" }, POSTMAN],
      rows: [
        { feature: "Works without an account", gostman: GOSTMAN_ACCOUNT, insomnia: partial("Local projects yes, cloud and mocks no"), bruno: included("Yes"), postman: POSTMAN_ACCOUNT },
        { feature: "In the browser, no install", gostman: GOSTMAN_WEB, insomnia: excluded("Desktop only"), bruno: excluded("Desktop only"), postman: POSTMAN_WEB },
        { feature: "Git commit and push in the app", gostman: included("Free, any team size"), insomnia: partial("Free for up to 3 users"), bruno: partial("Pro plan"), postman: POSTMAN_GIT },
        { feature: "Secret managers such as Vault", gostman: included("Free"), insomnia: partial("Enterprise plan"), bruno: partial("Ultimate plan"), postman: partial("Paid add-on") },
        { feature: "Design an OpenAPI spec", gostman: partial("View, lint and sync"), insomnia: included("Spec editor"), bruno: partial("Import and sync"), postman: included("Spec Hub") },
        { feature: "Live sync between people", gostman: excluded("Git or a link"), insomnia: included("Cloud Sync"), bruno: excluded("Git"), postman: included("Paid plans") },
        { feature: "Run in CI", gostman: GOSTMAN_CI, insomnia: included("Inso CLI"), bruno: included("bru, needs Node.js"), postman: included("Postman CLI, Newman") },
        { feature: "Open source", gostman: GOSTMAN_SOURCE, insomnia: included("Apache 2.0"), bruno: included("MIT"), postman: POSTMAN_SOURCE },
        { feature: "Paid plans, per user a month", gostman: included("None"), insomnia: partial("$12 and $45"), bruno: partial("$6, $11 and $18"), postman: partial("From $9") },
      ],
    },
    faq: {
      heading: "Questions about leaving Insomnia",
      entries: [
        { question: "What is the best free alternative to Insomnia?", answer: "It depends on what you use. For local files, Git and no account, look at Gostman and Bruno. For live cloud workspaces, Postman or Hoppscotch are closer. If you design OpenAPI specs in the same window, staying on Insomnia is reasonable." },
        { question: "Can I still use Insomnia without an account?", answer: "Yes, for local work. The Scratch Pad opens without signing in. Cloud Sync and mock servers need an account." },
        { question: "How do I move my Insomnia collections?", answer: "Export them as Insomnia v4 or v5, then drop the file on Import in Gostman. Folders, environments, auth, template tags and most insomnia.* scripts come across, and the summary lists what did not." },
        { question: "Does Gostman read the files Insomnia keeps in Git?", answer: "Yes. Insomnia's Git Sync writes the same v5 YAML files as its export, so you can import them from the repository." },
      ],
    },
    links: [{ label: "Gostman vs Insomnia", href: docPath("gostman-vs-insomnia") }, { label: "Coming from Insomnia", href: docPath("coming-from-insomnia") }, { label: "Bruno alternative", href: "/bruno-alternative" }, { label: "Postman alternative", href: "/postman-alternative" }],
  },
  {
    path: "thunder-client-alternative",
    title: "Thunder Client alternative for VS Code, free | Gostman",
    description: "Gostman is a free, open source Thunder Client alternative: send requests from VS Code, keep collections as YAML files in Git, and run them in CI. No account and no paid tier.",
    heading: "A Thunder Client alternative with nothing behind a paid plan",
    intro: "Gostman sends requests from VS Code like Thunder Client, and keeps the collection as one YAML file per request in your repository, so Git is the sync. The same folder opens in the desktop app and the web app and runs in CI, and every feature is in the free download.",
    code: "ext install Gostman.gostman",
    brands: ["vscode", "github", "github-actions"],
    sections: [
      {
        heading: "What you get without paying",
        items: [
          "A Send lens above each request file in VS Code, the collection in the Test Explorer and an environment picker in the status bar",
          "Collections saved in your workspace as plain YAML, with no limit on requests or collections",
          "Assertions, pre-request and post-response scripts, and a collection runner with CSV or JSON data files",
          "gostman run for CI, with JUnit, JSON and HTML reports",
          "A desktop app and a web app for when you are not in the editor, plus a mock server and an MCP server for coding agents",
        ],
      },
      {
        heading: "Moving over from Thunder Client",
        paragraphs: [
          "Export the collection and its environments from Thunder Client and import the files together. Requests, folders and environments come across, and the tests res-code, res-body, res-header and json-query become assertion rows. Other test types and unsupported auth are named in the import summary.",
        ],
      },
      {
        heading: "Where Thunder Client may suit you better",
        items: [
          "A request editor that opens inside VS Code itself; Gostman's extension sends saved requests and shows results, and editing happens in the file or the app",
          "Teams that already pay for Thunder Client and use its team features",
        ],
        links: [{ label: "Thunder Client pricing", href: "https://www.thunderclient.com/pricing" }],
      },
    ],
    links: [{ label: "VS Code extension", href: docPath("vscode") }, { label: "Importing other tools", href: docPath("import-export-and-specs") }],
  },
  {
    path: "hoppscotch-alternative",
    title: "Hoppscotch alternative: open source, no sign-in | Gostman",
    description: "Gostman is an open source Hoppscotch alternative for REST, GraphQL, gRPC, WebSocket and MCP. Collections are YAML files in Git, with a CLI for CI, a mock server and no account to sync.",
    heading: "A Hoppscotch alternative that keeps collections in Git",
    intro: "Hoppscotch and Gostman are both open source and both run in the browser. Gostman keeps a collection as a folder of YAML files that you commit with your code, so a team shares requests through pull requests rather than a hosted workspace, and the same folder runs in CI.",
    brands: ["hoppscotch", "github", "docker"],
    sections: [
      {
        heading: "What Gostman adds",
        items: [
          "Collections as one YAML file per request, with a Git panel in the desktop app",
          "gRPC with server reflection or .proto files, and MCP servers, next to REST, GraphQL and WebSocket",
          "A single gostman binary that runs a collection in CI with JUnit, JSON and HTML reports",
          "A local mock server, traffic capture, a load test and a secret scanner",
          "Secret managers such as Vault, AWS, Azure, Google Cloud, 1Password and Bitwarden",
          "An MCP server so a coding agent can use the same collection",
        ],
      },
      {
        heading: "Moving over from Hoppscotch",
        paragraphs: [
          "Export your collections and environments from Hoppscotch and import them together. Nested folders come across, <<name>> becomes {{name}}, and collection headers and auth become folder settings. pw.* scripts are kept as written and need rewriting, and the import summary lists them.",
        ],
      },
      {
        heading: "Where Hoppscotch may suit you better",
        items: [
          "Live team workspaces that sync through a server, hosted or self-hosted",
          "Signing in to see the same collections on every device without Git",
        ],
        links: [{ label: "Hoppscotch pricing", href: "https://hoppscotch.com/pricing", brand: "hoppscotch" }],
      },
    ],
    links: [{ label: "Importing other tools", href: docPath("import-export-and-specs") }, { label: "Collections and Git", href: docPath("collections-and-git") }],
  },
  {
    path: "yaak-alternative",
    title: "Yaak alternative: free for work, with a web app and CLI | Gostman",
    description: "Gostman is a free, open source Yaak alternative for REST, GraphQL, gRPC and WebSocket, with a web app, a CLI for CI, a mock server and collections as YAML files in Git. No licence key.",
    heading: "A Yaak alternative with a web app and a CI runner",
    intro: "Yaak and Gostman are both desktop API clients that keep requests as files you can put in Git. Gostman adds a web app that needs no install, and a command line that runs the same collection in CI. It is open source with no licence key, at home or at work.",
    code: "gostman run ./collection --env CI --reporter junit --output report.xml",
    brands: ["github", "github-actions", "docker"],
    sections: [
      {
        heading: "What Gostman adds",
        items: [
          "A web app in the browser, with no install and no sign-in",
          "gostman run for CI, with exit codes and JUnit, JSON and HTML reports",
          "Assertions and scripts on every request, and a collection runner with data files",
          "A local mock server, traffic capture, a load test and a secret scanner",
          "MCP requests, and an MCP server so a coding agent can use the same collection",
        ],
      },
      {
        heading: "Moving over from Yaak",
        paragraphs: [
          "Gostman does not read Yaak's own data files yet. Import the OpenAPI spec of the API, or copy each request as curl from Yaak and paste it into Gostman's address bar.",
        ],
      },
      {
        heading: "Where Yaak may suit you better",
        items: [
          "A plugin system for custom auth, template functions and importers",
          "A small native desktop app if you never need a browser version or a CI runner",
        ],
        links: [{ label: "Yaak pricing", href: "https://yaak.app/pricing" }],
      },
    ],
    links: [{ label: "Getting started", href: docPath("getting-started") }, { label: "Command line reference", href: docPath("cli") }],
  },
  {
    path: "posting-alternative",
    title: "Posting (posting.sh) alternative: a terminal API client | Gostman",
    description: "Gostman is a free, open source alternative to Posting (posting.sh). gostman tui sends, edits and commits YAML collections in your terminal, and the same files open in a desktop app, a web app and CI.",
    heading: "A Posting alternative that also runs in CI, the desktop and the browser",
    intro: "Posting (posting.sh) and Gostman both let you send requests from the terminal and keep them as YAML files you can commit. gostman tui is a terminal screen for a Gostman collection: browse requests, edit and send them, read the response and its checks, and stage and commit changes without leaving the terminal. The same folder opens in the desktop app and the web app, and runs in CI with gostman run.",
    code: TERMINAL_CODE,
    brands: ["github", "github-actions", "docker"],
    sections: [
      terminalUiSection(TERMINAL_UI_SHOT),
      TERMINAL_INSTALL_SECTION,
      {
        heading: "What Gostman adds",
        items: WHAT_GOSTMAN_ADDS,
      },
      {
        heading: "Moving over from Posting",
        paragraphs: [
          "Gostman does not read Posting's collection files yet. Copy each request as curl from Posting and paste it into Gostman's address bar, or import the OpenAPI spec of the API.",
        ],
      },
      {
        heading: "Where Posting may suit you better",
        items: [
          "Jump mode and 37 built-in themes; gostman tui has a command palette, mouse support and seven themes",
          "A collapsible JSON tree and full JSONPath queries; gostman tui searches a response and filters JSON with simpler paths such as .items[].id",
          "Server-sent events with a live log and gRPC streaming in the terminal",
          "More time in the field: gostman tui arrived in version 1.29 and has fewer terminal features",
        ],
        links: [
          { label: "Posting on GitHub", href: "https://github.com/darrenburns/posting", brand: "github" },
          { label: "posting.sh", href: "https://posting.sh" },
        ],
      },
    ],
    faq: {
      heading: "Questions about the terminal client",
      entries: [
        { question: "Is Gostman an alternative to Posting?", answer: "For sending requests from a terminal, yes: gostman tui browses, edits and sends the requests of a collection and shows the response. Posting has terminal features Gostman lacks, such as jump mode, a collapsible JSON tree and server-sent events, and gostman tui runs a whole folder with checks, which Posting does not. Gostman also has a desktop app, a web app and a CI runner for the same files." },
        TERMINAL_FAQ_YAML,
        TERMINAL_FAQ_DESKTOP,
        TERMINAL_FAQ_INSTALL,
        terminalFaqFree("Posting is open source under the Apache-2.0 licence."),
      ],
    },
    links: [TUI_DOCS_LINK, { label: "Command line reference", href: docPath("cli") }, { label: "Terminal API clients compared", href: "/terminal-api-client" }],
  },
  {
    path: "slumber-alternative",
    title: "Slumber alternative: a terminal API client | Gostman",
    description: "Gostman is a free, open source alternative to Slumber. gostman tui sends, edits and commits YAML collections in your terminal, and the same files open in a desktop app, a web app and CI.",
    heading: "A Slumber alternative that also runs in CI, the desktop and the browser",
    intro: "Slumber and Gostman both keep requests as YAML files in your repo and let you send them from the terminal. gostman tui is a terminal screen for a Gostman collection: browse requests, edit and send them, read the response and its checks, and stage and commit changes without leaving the terminal. The same folder opens in the desktop app and the web app, and runs in CI with gostman run.",
    code: TERMINAL_CODE,
    brands: ["github", "github-actions", "docker"],
    sections: [
      terminalUiSection(TERMINAL_UI_SHOT),
      TERMINAL_INSTALL_SECTION,
      {
        heading: "What Gostman adds",
        items: [...WHAT_GOSTMAN_ADDS, "Import from Postman, Bruno, OpenAPI, Insomnia, HAR and more, so a collection from another tool is a command away"],
      },
      {
        heading: "Moving over from Slumber",
        paragraphs: [
          "Gostman does not read slumber.yml yet. If the API has an OpenAPI spec, import it. Otherwise write each request as a curl command and paste it into Gostman's address bar.",
        ],
      },
      {
        heading: "Where Slumber may suit you better",
        items: [
          "Templates that build a request from other requests, files and shell commands, written in the collection file; Gostman chains requests with extraction rules and variables, so check that your flow fits",
          "A Python package, so you can run a collection from Python code",
          "Full JSONPath queries on a response in the terminal; gostman tui filters JSON with simpler paths such as .items[].id, and gostman send --select takes JSONPath on the command line",
          "More time in the field: gostman tui arrived in version 1.29 and has fewer terminal features",
        ],
        links: [{ label: "Slumber on GitHub", href: "https://github.com/LucasPickering/slumber", brand: "github" }],
      },
    ],
    faq: {
      heading: "Questions about the terminal client",
      entries: [
        { question: "Is Gostman an alternative to Slumber?", answer: "For sending requests from a terminal, yes: gostman tui browses, edits and sends the requests of a collection and shows the response. Slumber has templates that build requests from other requests, files and shell commands, and a Python package. Gostman also has a desktop app, a web app and a CI runner for the same files." },
        TERMINAL_FAQ_YAML,
        { question: "Can I import my Slumber collection?", answer: "Not directly. Gostman does not read slumber.yml yet. Import the OpenAPI spec of the API if there is one, or paste each request as a curl command into Gostman's address bar." },
        TERMINAL_FAQ_INSTALL,
        TERMINAL_FAQ_DESKTOP,
        terminalFaqFree("Slumber is MIT licensed too."),
      ],
    },
    links: [TUI_DOCS_LINK, { label: "Command line reference", href: docPath("cli") }, { label: "Terminal API clients compared", href: "/terminal-api-client" }, { label: "ATAC alternative", href: "/atac-alternative" }, { label: "Posting alternative", href: "/posting-alternative" }],
  },
  {
    path: "atac-alternative",
    title: "ATAC alternative: a terminal API client | Gostman",
    description: "Gostman is a free, open source alternative to ATAC. gostman tui sends, edits and commits YAML collections in your terminal, and the same files open in a desktop app, a web app and CI.",
    heading: "An ATAC alternative that also runs in CI, the desktop and the browser",
    intro: "ATAC and Gostman are both free terminal API clients that keep requests as files on your disk, with no account. gostman tui is a terminal screen for a Gostman collection: browse requests, edit and send them, read the response and its checks, and stage and commit changes. The same folder opens in the desktop app and the web app, and runs in CI with gostman run.",
    code: TERMINAL_CODE,
    brands: ["github", "github-actions", "docker"],
    sections: [
      terminalUiSection(TERMINAL_UI_GIT_SHOT),
      TERMINAL_INSTALL_SECTION,
      {
        heading: "What Gostman adds",
        items: ["GraphQL and gRPC requests, and OAuth 2.0 sign-in, which ATAC lists as not supported yet", ...WHAT_GOSTMAN_ADDS],
      },
      {
        heading: "Moving over from ATAC",
        paragraphs: [
          "Gostman does not read ATAC's collection files yet. ATAC exports a request as cURL, so copy each request as curl and paste it into Gostman's address bar, or import the OpenAPI spec of the API.",
        ],
      },
      {
        heading: "Where ATAC may suit you better",
        items: [
          "WebSocket and MQTT clients in the terminal; gostman tui lists those requests in the tree but does not send them, and gostman run skips them too",
          "Pre- and post-request scripts that you write in the terminal; gostman tui runs a request's scripts and checks when it sends, but you edit them in the app or in the YAML file",
          "Export of a request to PHP Guzzle, Node Axios and Rust Reqwest from the terminal; gostman tui copies a request as curl, and the desktop and web apps generate code for other languages",
          "Vim key bindings; gostman tui uses its own keys",
          "More time in the field: gostman tui arrived in version 1.29 and has fewer terminal features",
        ],
        links: [{ label: "ATAC on GitHub", href: "https://github.com/Julien-cpsn/ATAC", brand: "github" }],
      },
    ],
    faq: {
      heading: "Questions about the terminal client",
      entries: [
        { question: "Is Gostman an alternative to ATAC?", answer: "For sending HTTP, GraphQL and gRPC requests from a terminal, yes: gostman tui browses, edits and sends the requests of a collection and shows the response. ATAC has WebSocket and MQTT clients and request scripts in the terminal, which gostman tui does not. Gostman also has a desktop app, a web app and a CI runner for the same files." },
        { question: "Can gostman tui send WebSocket and MQTT requests?", answer: "No. Those requests show in the tree, but gostman tui skips them when you send, and so does gostman run. The desktop app sends WebSocket and MQTT requests." },
        TERMINAL_FAQ_YAML,
        { question: "Can I import my ATAC collection?", answer: "Not directly. Gostman does not read ATAC's files yet. ATAC exports a request as cURL, and you can paste a curl command into Gostman's address bar." },
        TERMINAL_FAQ_INSTALL,
        terminalFaqFree("ATAC is MIT licensed too."),
      ],
    },
    links: [TUI_DOCS_LINK, { label: "Command line reference", href: docPath("cli") }, { label: "Terminal API clients compared", href: "/terminal-api-client" }, { label: "Slumber alternative", href: "/slumber-alternative" }, { label: "Posting alternative", href: "/posting-alternative" }],
  },
  {
    path: "terminal-api-client",
    title: "Terminal API client: install gostman tui in one line | Gostman",
    description: "gostman tui is a free, open source terminal API client. Browse, edit and send requests, read responses and checks, and commit changes. It installs without the desktop app, and the collection also runs in CI.",
    heading: "A terminal API client you can install in one line",
    intro: "gostman tui is a terminal screen for a Gostman collection. It sends HTTP, GraphQL, gRPC and MCP requests, shows each response with the checks that ran, runs a whole folder with live pass and fail, and has a command palette and a Git tab for the files that changed. It comes with the gostman command line, so you can install it without the desktop app. The same collection opens in the desktop app and the web app, and runs in CI with gostman run.",
    code: TERMINAL_CODE,
    brands: ["github", "github-actions", "docker"],
    sections: [
      terminalUiSection(TERMINAL_UI_SHOT),
      TERMINAL_INSTALL_SECTION,
      {
        heading: "Open a collection",
        paragraphs: [
          "Run gostman tui in a folder, or give it a path. The argument can be a Gostman workspace folder, a Bruno or OpenCollection folder, or a Gostman export file. In a Gostman workspace you can edit requests and saving writes the YAML files. A Bruno folder or an export file opens read-only.",
          "A Postman collection or an OpenAPI spec is not opened directly. Run gostman import <file> --out <folder> first, then open that folder. Add --env to pick the starting environment, and --trust to let the Git tab stage, commit and sync.",
        ],
        links: [{ label: "Importing other tools", href: docPath("import-export-and-specs") }, TUI_DOCS_LINK],
      },
      {
        heading: "Keys",
        items: [
          "tab and shift+tab move focus between the tree, the request and the response",
          "enter sends the selected request, and esc cancels one that is being sent",
          "e edits the selected request, in a Gostman workspace",
          "E switches to the next environment",
          "F1 and F2 open the Collections tab and the Git tab, and ? shows every key",
          "In the Git tab, space stages a file, c commits, f fetches, p pulls and P pushes",
          "q quits",
        ],
      },
      {
        heading: "Git in the same screen",
        paragraphs: [
          "The Git tab lists the changed files with the diff beside them. Until you start with --trust it only shows status and diffs, because a repository can carry filters and hooks that run commands when you stage or commit.",
        ],
        shot: TERMINAL_UI_GIT_SHOT,
      },
      {
        heading: "What it sends",
        paragraphs: [
          "gostman tui sends HTTP, GraphQL, gRPC and MCP requests through the same engine as gostman run. WebSocket and MQTT requests show in the tree but are skipped when you send.",
          "For GraphQL, gRPC, MCP and WebSocket requests the editor changes only the method and the URL. Edit their other fields in the app or in the YAML file.",
        ],
      },
      {
        heading: "The same collection beyond the terminal",
        items: [
          "The desktop app for Windows, macOS and Linux, and the web app in the browser, with no account",
          "The VS Code extension, with a Send lens and the Test Explorer",
          "This terminal UI, and the gostman command line for one-off sends",
          "CI, where gostman run runs the collection with its checks and writes JUnit, JSON or HTML reports",
          "A coding agent, through the MCP server",
          "HTTP, GraphQL, gRPC, WebSocket, MQTT and MCP requests are saved in the same collection as your REST calls",
        ],
      },
      {
        heading: "Compare with other terminal clients",
        paragraphs: ["Posting, Slumber and ATAC are terminal API clients too. Each has things it does better, and each page below says where."],
        links: [
          { label: "Posting alternative", href: "/posting-alternative" },
          { label: "Slumber alternative", href: "/slumber-alternative" },
          { label: "ATAC alternative", href: "/atac-alternative" },
        ],
      },
    ],
    comparison: comparisonOf(
      "terminal API",
      [{ id: "posting", name: "Posting" }, { id: "slumber", name: "Slumber" }, { id: "atac", name: "ATAC" }],
      [
        { feature: "Open source licence", gostman: included("MIT"), posting: included("Apache-2.0"), slumber: included("MIT"), atac: included("MIT") },
        { feature: "Collection as files you can commit", gostman: GOSTMAN_GIT, posting: included("YAML files"), slumber: included("YAML collection, slumber.yml, kept in your repo"), atac: included("JSON or YAML files") },
        { feature: "Terminal interface", gostman: included("Command palette, mouse, seven themes, Git tab"), posting: included("Jump mode, mouse support, 37 themes"), slumber: included("Terminal UI, with a CLI and a Python package"), atac: included("Vim key bindings and themes") },
        { feature: "Notable in the terminal", gostman: included("Runs a whole folder with checks; response search and JSON path filter; copy as curl; history"), posting: included("Response search, collapsible JSON tree, JSONPath filter"), slumber: included("Requests built from other requests, files and shell commands; JSONPath filter; profiles"), atac: included("Pre- and post-request scripts; HTTP, WebSocket and MQTT") },
        { feature: "Moving requests in and out", gostman: included("Imports Postman, Bruno, OpenAPI, Insomnia, HAR and more"), posting: partial("Copy a request as curl"), slumber: included("Imports from Insomnia and others"), atac: partial("Exports to cURL, PHP Guzzle, Node Axios and Rust Reqwest") },
      ],
      "December 2026",
    ),
    faq: {
      heading: "Questions about the terminal client",
      entries: [
        TERMINAL_FAQ_INSTALL,
        { question: "How do I install only gostman tui?", answer: `Install the gostman command line, which includes it. On macOS or Linux run ${HOMEBREW_CLI_COMMAND} or ${INSTALL_SH_COMMAND}. On Windows run ${SCOOP_BUCKET_COMMAND}, then ${SCOOP_CLI_COMMAND}, or run ${INSTALL_PS1_COMMAND} in PowerShell. Then run ${TUI_COMMAND} in a folder with a collection.` },
        { question: "Can it open a Postman collection or an OpenAPI spec?", answer: "Not directly. Run gostman import on the file to write a folder of YAML requests, then open that folder with gostman tui. Bruno and OpenCollection folders and Gostman export files open as they are, read-only." },
        TERMINAL_FAQ_DESKTOP,
        TERMINAL_FAQ_YAML,
        terminalFaqFree("Posting is Apache-2.0, and Slumber and ATAC are MIT."),
      ],
    },
    links: [TUI_DOCS_LINK, { label: "Install the command line", href: `${docPath("getting-started")}#install-the-command-line` }, { label: "Command line reference", href: docPath("cli") }],
  },
  {
    path: "online-api-tester",
    title: "Test an API online, free and without sign-up | Gostman",
    description: "Send REST, GraphQL, gRPC and WebSocket requests from your browser with no install and no account. Paste a curl command, add checks, and save requests you can export.",
    heading: "Test an API online, with no sign-up",
    intro: "Open Gostman in your browser and send a request in seconds. Paste a URL or a curl command, add headers, auth and a body, and read the response with timing, headers and cookies. Nothing to install and no account to create.",
    sections: [
      {
        heading: "Send your first request",
        steps: [
          { title: `Open ${WEB_APP_ADDRESS}.`, text: "The web app opens on a request tab. There is no sign-in screen, and nothing is installed." },
          { title: "Paste a URL or a curl command.", text: "A curl command pasted into the address bar fills in the method, URL, headers, body, basic auth, cookies and timeout. Copy as cURL from Chrome, Edge and Firefox pastes as it was copied, in the bash and the Windows form." },
          { title: "Add headers, auth and a body.", text: "Bodies can be JSON, text, XML, SOAP, URL-encoded form, multipart or a file. Auth covers Bearer, Basic, API key and OAuth 2." },
          { title: "Press Send and read the response.", text: "The status, time and size sit above the body. JSON is shown as a tree you can filter with JSONPath, next to the headers, cookies and a timeline of the exchange." },
          { title: "Keep it.", text: "Save the request to a collection, add checks so every send tests the response, or copy it as code for one of 21 targets, from cURL and Python to C#, Swift and PowerShell." },
        ],
        shot: { file: "gostman-gui/frontend/src/assets/landing/rest.webp", alt: "A POST request to {{base_url}}/auth/login with a JSON body, and a 200 OK response with a token and the signed-in user shown as a JSON tree" },
      },
      {
        heading: "What you can do in the browser",
        items: [
          "REST requests with JSON, XML, form, multipart and file bodies",
          "GraphQL with a schema browser and query builder, gRPC with server reflection, WebSocket, Socket.IO and MQTT sessions, and MCP servers",
          "Environments and {{variables}}, with dynamic values such as {{$randomEmail}}",
          "Checks and scripts that run on every send, and a runner for a whole collection with CSV or JSON data files",
          "Import from Postman, Insomnia, Bruno, OpenAPI, HAR and curl, and export back to Postman, OpenAPI, HAR, Bruno and Markdown",
        ],
      },
      {
        heading: "Where your data is kept",
        paragraphs: [
          `Collections and environments are kept in your browser's IndexedDB, not on a server. Clearing the site data for ${SITE_HOST} deletes them, so export a collection, or use the desktop app or a folder in Git, for anything you want to keep.`,
          "Browsers cannot call most APIs directly, so each request goes through a small hosted relay. It sends your request and returns the answer, and stores neither; its code is open source. WebSocket connections go straight from your browser.",
          "Responses larger than 3 MB are cut off in the web app. The desktop app reads up to 50 MB.",
        ],
      },
      {
        heading: "When the API is on your computer",
        paragraphs: [
          WEB_APP_REACH,
          "Start gostman relay and choose it under Preferences, Privacy, and the web app sends through your own computer. The desktop app needs no relay, and adds proxy and certificate settings.",
        ],
      },
    ],
    comparison: comparisonOf("online API", [{ id: "reqbin", name: "ReqBin" }, HOPPSCOTCH, { id: "postman", name: "Postman web" }], [
      { feature: "Send a request with no account", gostman: included("Yes"), reqbin: included("Yes"), hoppscotch: included("Yes, sign-in optional"), postman: excluded("Redirects to sign-in") },
      { feature: "Paste a curl command", gostman: included("Fills method, headers, body and auth"), reqbin: included("Yes"), hoppscotch: included("Yes"), postman: included("Yes") },
      { feature: "Reach localhost from the browser", gostman: partial("Through gostman relay"), reqbin: partial("Needs a Chrome extension"), hoppscotch: partial("Needs its agent, extension or proxy"), postman: partial("Needs the desktop agent") },
      { feature: "Desktop app", gostman: GOSTMAN_DESKTOP, reqbin: excluded("No desktop app"), hoppscotch: included("Yes"), postman: included("Yes") },
      { feature: "Requests as files in Git", gostman: GOSTMAN_GIT, reqbin: excluded("Cloud saves after sign-up"), hoppscotch: partial("JSON export"), postman: POSTMAN_GIT },
      { feature: "Run saved requests in CI", gostman: GOSTMAN_CI, reqbin: excluded("No CLI in its docs"), hoppscotch: partial("hopp test, in alpha"), postman: included("Postman CLI") },
    ]),
    faq: {
      heading: "Questions about testing APIs online",
      entries: [
        { question: "Do I need an account to test an API online?", answer: `No. Gostman has no accounts at all. Open ${WEB_APP_ADDRESS}, paste a URL and press Send.` },
        { question: "Is the online API tester free?", answer: "Yes. Gostman is open source and every feature is free, in the browser, the desktop app and the command line." },
        { question: "Can I test a localhost API from the browser?", answer: "Not through the hosted relay, which cannot reach localhost or private addresses. Start gostman relay on your computer and choose it in Preferences, or use the desktop app." },
        { question: "Does the relay store my requests or tokens?", answer: "No. It sends the request and returns the answer and keeps neither. Vercel, which hosts it, keeps standard request logs such as the time, path, status and IP address, but not the request body. If you would rather nothing passed through a third party, use a local relay or the desktop app." },
        { question: "Can I paste a curl command?", answer: "Yes. Paste it into the address bar and Gostman fills in the method, URL, headers, body, basic auth, cookies and timeout. Options with no counterpart, such as -o, are ignored." },
        { question: "Can I keep the requests I make?", answer: "Yes. Save them to a collection in the browser, export the collection, or open the same requests in the desktop app as YAML files you commit to Git." },
      ],
    },
    links: [
      { label: "Getting started", href: docPath("getting-started") },
      { label: "Requests and responses", href: docPath("requests-and-responses") },
      { label: "Local relay for the web app", href: `${docPath("cli")}#local-relay-for-the-web-app` },
    ],
  },
  {
    path: "grpc-client",
    title: "gRPC client with a GUI, free and open source | Gostman",
    description: "A gRPC client for the desktop and the browser. Call methods with server reflection or .proto files, unary and live streaming, with metadata and TLS, and run the same calls as tests in CI.",
    heading: "A gRPC client with a GUI, for the desktop and the browser",
    intro: "Choose GRPC, enter grpc://host:port or grpcs://host:port, and load the services through server reflection or your .proto files. Pick a method, start from a generated example message, and send. The same request runs as a test in CI.",
    sections: [
      {
        heading: "Call a gRPC method",
        steps: [
          { title: "Enter the address.", text: "Use grpc://host:port for plaintext and grpcs://host:port for TLS. A bare host:port is plaintext, except on port 443, which uses TLS." },
          { title: "Load the services.", text: "Select Load to ask the server through reflection, or Add .proto files or Add folder when the server has reflection turned off. Gostman compiles the files and lists their services." },
          { title: "Pick a method.", text: "Methods are grouped by service, and a label shows whether it is unary, server streaming, client streaming or bidirectional. Use example fills in a message built from the method's input type." },
          { title: "Send and read the reply.", text: "The status shows the gRPC code and its name, such as 0 OK. The response headers list the header and trailer metadata, grpc-status and grpc-message." },
        ],
        shot: { file: "gostman-gui/frontend/src/assets/landing/grpc.webp", alt: "A gRPC request with the source set to Server reflection, the method storefront.v1.Catalog/GetProduct, a JSON message and a 0 OK response" },
      },
      {
        heading: "What it does",
        items: [
          "Services from server reflection, or from .proto files and whole folders that Gostman compiles",
          "Unary, server streaming, client streaming and bidirectional methods",
          "JSON messages converted with the protobuf JSON mapping, with {{variables}} and dynamic values",
          "Headers sent as metadata, with header and trailer metadata in the response",
          "gRPC over HTTP/2, gRPC-Web, gRPC-Web text and Connect transports",
          "Proxy, CA certificates and client certificates in the desktop app and gostman run",
        ],
      },
      {
        heading: "Without server reflection",
        paragraphs: [
          "Add folder adds every .proto file in a folder and keeps each file's path inside it, like grpcurl -import-path, so two files called status.proto in different folders stay distinct and imports resolve without reflection. The files are saved with the request.",
          "In a folder workspace and the command line, Import roots point at directories in your repository instead, such as proto and vendor/googleapis, and can be set once for a whole folder or collection. The web app keeps an uploaded copy of a Protobuf folder in the collection settings.",
        ],
      },
      {
        heading: "Live streams and repeatable ones",
        paragraphs: [
          "In the desktop app, Open stream keeps a streaming call open while you work. Send a message, read the reply, change the text and send again, then select End stream to finish. Replies are listed with their time as they arrive, and the trailers and final status show at the end. It covers client, server and bidirectional streaming over gRPC on HTTP/2.",
          "Send does the same call in one step, so a test can check it. Write a JSON array to send several messages up front, and the response is a JSON array of every message received. The web app and gostman run use this form.",
        ],
      },
      sameCollectionSection(WEB_APP_REACH, "gRPC-Web and Connect are plain HTTP POST requests, so they also work through HTTP proxies. gRPC-Web needs the .proto files, because it cannot use reflection."),
    ],
    comparison: comparisonOf("gRPC", [{ id: "grpcurl", name: "grpcurl" }, POSTMAN, { id: "kreya", name: "Kreya" }], [
      { feature: "In the browser, no install", gostman: GOSTMAN_WEB, grpcurl: excluded("Command line only"), postman: POSTMAN_WEB, kreya: excluded("Desktop only") },
      { feature: "Desktop app", gostman: GOSTMAN_DESKTOP, grpcurl: excluded("Command line only"), postman: included("Yes"), kreya: included("Yes") },
      { feature: "Works without an account", gostman: GOSTMAN_ACCOUNT, grpcurl: included("Yes"), postman: POSTMAN_ACCOUNT, kreya: included("Account only for paid plans") },
      { feature: "Open source", gostman: GOSTMAN_SOURCE, grpcurl: included("MIT"), postman: POSTMAN_SOURCE, kreya: excluded("Not open source") },
      { feature: "Server reflection and .proto files", gostman: included("Both, and whole folders"), grpcurl: included("Both, and protosets"), postman: included("Both"), kreya: included("Both") },
      { feature: "Streaming methods", gostman: included("All four kinds, live on the desktop"), grpcurl: included("All four kinds"), postman: included("All four kinds"), kreya: included("All four kinds") },
      { feature: "Requests as files in Git", gostman: GOSTMAN_GIT, grpcurl: excluded("No saved requests"), postman: POSTMAN_GIT, kreya: included("Git-friendly files") },
      { feature: "Run saved calls in CI", gostman: GOSTMAN_CI, grpcurl: partial("Scriptable, no saved requests"), postman: partial("gRPC runs need a paid plan"), kreya: partial("Tests and collections on Pro") },
    ]),
    faq: {
      heading: "Questions about the gRPC client",
      entries: [
        { question: "Is there a gRPC client with a GUI, not just grpcurl?", answer: "Yes. Gostman is a graphical gRPC client: pick a service and method from a list, edit the JSON message, set metadata and read the status and headers in the same window. It runs in the browser and as a desktop app, and the saved calls also run from the command line in CI." },
        { question: "Can I call a gRPC API from the browser?", answer: `Yes. The web app at ${WEB_APP_ADDRESS} calls gRPC servers through its hosted relay, with reflection or .proto files. The relay cannot reach localhost or private addresses, so use the desktop app or gostman relay for those.` },
        { question: "Does it work when server reflection is turned off?", answer: "Yes. Add the .proto files, or a whole folder of them, and Gostman compiles them and lists the services. Imports resolve by path inside the folder." },
        { question: "Does Gostman support bidirectional streaming?", answer: "Yes. In the desktop app, Open stream keeps the call open, so you can read a reply and then send the next message. In the web app and in gostman run the messages you write as a JSON array are sent up front, and the replies are shown together when the stream ends." },
        { question: "How do I send auth tokens and metadata?", answer: "Request headers are sent as gRPC metadata, with keys lower-cased, and the Auth tab adds Bearer, Basic or API key auth as it does for HTTP." },
        { question: "Can I run gRPC calls in CI?", answer: "Yes. Save the call in a collection, add checks, and gostman run sends it with every other request and writes JUnit, JSON or HTML reports." },
        { question: "Is it free?", answer: "Yes. Gostman is open source with no account and no paid tier." },
      ],
    },
    links: [
      { label: "gRPC in the docs", href: `${docPath("protocols")}#grpc` },
      { label: "Network settings and client certificates", href: `${docPath("secrets-and-network")}#network-settings` },
      { label: "Command line reference", href: docPath("cli") },
    ],
  },
  {
    path: "websocket-client",
    title: "WebSocket client online, with Socket.IO and MQTT | Gostman",
    description: "An online WebSocket client that also speaks Socket.IO, MQTT, SignalR and GraphQL subscriptions. Send messages with variables, read a message log, save messages and auto-reconnect.",
    heading: "A WebSocket client with Socket.IO and MQTT",
    intro: "Enter a ws:// or wss:// URL and connect. Send text or JSON, read every message in a log, and keep the messages you send often with the request. In the browser, WebSocket connections go straight from your computer.",
    sections: [
      {
        heading: "Connect and send",
        steps: [
          { title: "Enter a ws:// or wss:// URL.", text: "Send becomes Connect. Placeholders in the URL and headers are filled in from the active environment." },
          { title: "Connect.", text: "The status reads Connecting, then Connected. Each tab keeps its own session, and closing the tab ends it." },
          { title: "Type a message and press Ctrl+Enter.", text: "Variables and dynamic values such as {{$randomEmail}} are filled in when the message is sent, and the log shows it as it went out." },
          { title: "Save the messages you reuse.", text: "Saved messages are part of the request, so they travel with exports and with the collection folder in Git." },
        ],
        shot: { file: "gostman-gui/frontend/src/assets/landing/websocket.webp", alt: "A WebSocket session connected to ws://localhost:4000/live: a hello message, a subscribe message that was sent and three order events received in the log" },
      },
      {
        heading: "Socket.IO",
        paragraphs: ["Choose Socket.IO in the protocol list to talk to a Socket.IO 3 or 4 server. The URL path is the namespace, Path changes /socket.io/ for servers set up with another one, and Auth payload is the JSON object the server reads as socket.handshake.auth. Type an event name and its argument; received events show their name above the arguments, and acknowledgements show with their id."],
        shot: { file: "screenshots/socketio.webp", alt: "A Socket.IO session that joined the / namespace, received a welcome event, emitted question with a JSON argument and received question:ack back" },
      },
      {
        heading: "MQTT over WebSocket",
        paragraphs: ["Choose MQTT to talk to a broker over MQTT 3.1.1, such as ws://localhost:8080/mqtt. Subscribe to a topic filter like sensors/#, publish to a topic at QoS 0, and read each message under its topic. Basic auth sends a user name and password. In the desktop app you can also use mqtt://host (port 1883) or mqtts://host (port 8883, TLS) for a broker that only listens on TCP; the connection follows your proxy and certificate settings. A browser cannot open a TCP connection, so the web app reaches brokers over ws:// and wss:// only."],
        shot: { file: "screenshots/mqtt.webp", alt: "An MQTT session subscribed to sensors/#, receiving readings on sensors/warehouse and sensors/cold-store" },
      },
      {
        heading: "SignalR and GraphQL subscriptions",
        items: [
          "SignalR hubs with the JSON protocol: Gostman negotiates, completes the handshake, sends invocations and answers pings. MessagePack is not supported.",
          "GraphQL subscriptions with the graphql-transport-ws protocol used by graphql-ws and Apollo Server. The older subscriptions-transport-ws protocol is not supported.",
        ],
        shot: { file: "screenshots/graphql-subscription.webp", alt: "A GraphQL subscription over WebSocket: the connection is acknowledged, then each result arrives as next" },
      },
      {
        heading: "The message log",
        items: [
          "Each entry shows a time, whether it was sent, received, info, a warning or an error, and the text, with a button to copy it",
          "The log keeps the latest 1000 entries; text longer than 10,000 characters is shortened, and binary messages show as hexadecimal bytes",
          "Auto-reconnect waits 3 seconds after a connection closes or fails and tries again",
        ],
      },
      {
        heading: "Browser and desktop",
        paragraphs: [
          "A browser can set only the Sec-WebSocket-Protocol header on a WebSocket, so the web app sends that one and lists the others it cannot send. The desktop app sends every header, including Authorization.",
          "WebSocket requests live in the same collection as your REST calls, with the same environments and variables. They are interactive sessions, so the collection runner and gostman run skip them.",
        ],
      },
    ],
    comparison: comparisonOf("WebSocket", [POSTMAN, HOPPSCOTCH], [
      { feature: "In the browser, no install", gostman: included("Connects straight from the browser"), postman: POSTMAN_WEB, hoppscotch: included("hoppscotch.io") },
      { feature: "Desktop app", gostman: included("Sends every header"), postman: included("Yes"), hoppscotch: included("Yes") },
      { feature: "Works without an account", gostman: GOSTMAN_ACCOUNT, postman: POSTMAN_ACCOUNT, hoppscotch: included("Sign-in optional") },
      { feature: "Open source", gostman: GOSTMAN_SOURCE, postman: POSTMAN_SOURCE, hoppscotch: included("MIT") },
      { feature: "Socket.IO", gostman: included("Socket.IO 3 and 4"), postman: included("Yes"), hoppscotch: included("Yes") },
      { feature: "MQTT", gostman: included("MQTT 3.1.1, also over TCP on the desktop"), postman: included("Yes"), hoppscotch: included("Yes") },
      { feature: "Requests as files in Git", gostman: included("Saved messages travel with the request"), postman: POSTMAN_GIT, hoppscotch: partial("JSON export") },
    ]),
    faq: {
      heading: "Questions about the WebSocket client",
      entries: [
        { question: "Can I test a WebSocket online without installing anything?", answer: `Yes. Open ${WEB_APP_ADDRESS}, enter a ws:// or wss:// URL and select Connect. The connection goes straight from your browser, not through a server.` },
        { question: "Can I send an Authorization header on a WebSocket?", answer: "In the desktop app, yes: it sends every header. In the browser only Sec-WebSocket-Protocol can be set, because browsers do not allow other headers on a WebSocket. Socket.IO servers can read a token from the Auth payload instead." },
        { question: "Does it support Socket.IO?", answer: "Yes, Socket.IO 3 and 4, with namespaces, a custom path, an auth payload, events and acknowledgements." },
        { question: "Can it connect to an MQTT broker?", answer: "Yes, with MQTT 3.1.1. The web app reaches brokers over ws:// and wss://. The desktop app also connects over TCP, with mqtt:// on port 1883 and mqtts:// on port 8883." },
        { question: "Does it reconnect automatically?", answer: "Turn on Auto-reconnect and Gostman waits 3 seconds after the connection drops, then tries again." },
        { question: "Is it free?", answer: "Yes. Gostman is open source with no account and no paid tier." },
      ],
    },
    links: [
      { label: "WebSocket in the docs", href: `${docPath("protocols")}#websocket` },
      { label: "SignalR test client", href: "/signalr-client" },
      { label: "Socket.IO", href: `${docPath("protocols")}#socketio` },
      { label: "MQTT", href: `${docPath("protocols")}#mqtt` },
    ],
  },
  {
    path: "graphql-client",
    title: "GraphQL client online, with schema browser | Gostman",
    description: "An online GraphQL client: write queries with variables, browse the schema, build queries by clicking fields, upload files and run subscriptions over WebSocket or server-sent events. Free, no account.",
    heading: "A GraphQL client with a schema browser",
    intro: "Choose GRAPHQL, write a query and its variables, and send. Load the schema to browse types and fields, or build a query by picking fields, then add checks so the same query works as a test in the app and in CI.",
    sections: [
      {
        heading: "Send a query",
        steps: [
          { title: "Choose GRAPHQL and enter the endpoint.", text: "Gostman sends a POST request with a JSON body that holds the query and, when you give them, the variables." },
          { title: "Write the query.", text: "The editor checks the syntax as you type and shows an error with its line and column. Prettify reformats the query." },
          { title: "Add variables.", text: "Variables are a JSON object, and {{placeholders}} in them come from your environment." },
          { title: "Send and check the result.", text: "The response opens as a JSON tree. Add checks on the body, and the query becomes a test." },
        ],
        shot: { file: "gostman-gui/frontend/src/assets/landing/graphql.webp", alt: "A GraphQL request named Countries by continent with a query, a Variables (JSON) section, the schema browser and a 200 OK response that shows the countries" },
      },
      {
        heading: "Schema browser and query builder",
        paragraphs: [
          "Select Schema, then Fetch schema, and Gostman sends an introspection query with the URL, headers and auth of the request. Search types and fields by name, and expand a type to see its fields, arguments and descriptions.",
          "Builder uses the same schema. Switch between Query, Mutation and Subscription, tick fields and arguments, and Gostman writes the query into the editor and updates the variables. Fields a fragment already selects stay locked, so the builder never fights a query you wrote by hand.",
        ],
      },
      {
        heading: "Subscriptions and file uploads",
        items: [
          "Subscriptions over WebSocket with graphql-transport-ws, the protocol of graphql-ws and Apollo Server, with the request's headers and auth sent in connection_init",
          "Subscriptions delivered as server-sent events, with Stream as server-sent events turned on",
          "File uploads with the GraphQL multipart request spec: name the variable a file belongs to, such as input.avatar, and Gostman sends operations, map and one part per file",
        ],
      },
      sameCollectionSection(WEB_APP_REACH),
    ],
    comparison: comparisonOf("GraphQL", [POSTMAN, { id: "altair", name: "Altair" }, { id: "insomnia", name: "Insomnia" }], [
      { feature: "In the browser, no install", gostman: GOSTMAN_WEB, postman: POSTMAN_WEB, altair: included("Web app"), insomnia: excluded("Desktop only") },
      { feature: "Works without an account", gostman: GOSTMAN_ACCOUNT, postman: POSTMAN_ACCOUNT, altair: included("Sign-in only for cloud saves"), insomnia: partial("Scratch Pad only") },
      { feature: "Open source", gostman: GOSTMAN_SOURCE, postman: POSTMAN_SOURCE, altair: included("MIT"), insomnia: included("Apache-2.0") },
      { feature: "Schema browser", gostman: included("Search types and fields"), postman: included("Yes"), altair: included("Docs viewer"), insomnia: included("Show Documentation") },
      { feature: "Build a query by picking fields", gostman: included("Fields and arguments"), postman: included("Visual query editor"), altair: partial("Add queries from the docs"), insomnia: excluded("Not in its docs") },
      { feature: "Subscriptions", gostman: included("WebSocket or server-sent events"), postman: included("Yes"), altair: included("WebSocket and server-sent events"), insomnia: included("Yes") },
      { feature: "Requests as files in Git", gostman: GOSTMAN_GIT, postman: POSTMAN_GIT, altair: partial("Export and import"), insomnia: included("Git Sync, free up to 3 users") },
    ]),
    faq: {
      heading: "Questions about the GraphQL client",
      entries: [
        { question: "Can I use it as an online GraphQL playground?", answer: `Yes. Open ${WEB_APP_ADDRESS}, choose GRAPHQL, enter the endpoint and send. There is no account and nothing to install.` },
        { question: "How does the schema browser get the schema?", answer: "It sends an introspection query with the request's own URL, headers and auth, so it works with APIs that need a token. A server with introspection turned off returns no schema." },
        { question: "Does it support subscriptions?", answer: "Yes, over WebSocket with the graphql-transport-ws protocol, or as server-sent events. The older subscriptions-transport-ws protocol is not supported." },
        { question: "Can I upload files to a GraphQL API?", answer: "Yes, with the GraphQL multipart request spec, from the Files tab. In the web app files are limited to 3 MB." },
        { question: "Can I run GraphQL queries in CI?", answer: "Yes. Queries over HTTP are saved in the collection with their checks, and gostman run sends them like any other request." },
      ],
    },
    links: [
      { label: "GraphQL in the docs", href: `${docPath("protocols")}#graphql` },
      { label: "GraphQL subscriptions", href: `${docPath("protocols")}#graphql-subscriptions` },
    ],
  },
  {
    path: "mcp-client",
    title: "Test MCP servers: a free MCP client and inspector | Gostman",
    description: "Load an MCP server over Streamable HTTP or stdio, call its tools, read resources and get prompts, sign in with OAuth, and add checks that run in CI. Speaks MCP 2026-07-28 and earlier revisions.",
    heading: "Test MCP servers like any other API",
    intro: "Choose MCP and enter the server's URL. Gostman loads its tools, resources, resource templates and prompts, and you call them with JSON arguments. Save the calls in a collection and add checks, so the same tests run in CI.",
    code: "stdio:npx -y @modelcontextprotocol/server-everything",
    brands: ["claude", "openai", "cursor"],
    sections: [
      {
        heading: "Call a tool",
        steps: [
          { title: "Choose MCP and enter the server.", text: "A remote server is its Streamable HTTP URL. In the desktop app, stdio: followed by a command starts a local server." },
          { title: "Load it.", text: "The server line shows its name, version and the MCP protocol version in use, and Checks counts the problems found in its tool definitions." },
          { title: "Pick a tool.", text: "Its description appears under the toolbar, Schema shows the JSON Schema of its arguments, and Use example fills in arguments built from that schema." },
          { title: "Send.", text: "The body is the server's result with content and isError. A tool error, a JSON-RPC error or an HTTP error each count as a failure." },
        ],
        shot: { file: "gostman-gui/frontend/src/assets/landing/mcp.webp", alt: "An MCP request with the server line storefront-mcp 1.2.0, the search_products tool, JSON arguments and an OK response" },
      },
      {
        heading: "What it does",
        items: [
          "Remote servers over Streamable HTTP, and local servers over stdio in the desktop app",
          "Call tool, read resource and get prompt, plus list operations that follow every page",
          "MCP 2026-07-28 and the revisions that start with initialize, back to 2024-11-05",
          "Sign in with OAuth, following the MCP authorization specification step by step",
          "Progress and log notifications listed with the time each arrived, and images and audio in results shown as media",
          "structuredContent checked against the tool's output schema",
          "Tool errors count as failures in the collection runner and gostman run",
        ],
      },
      {
        heading: "Checks on tool definitions",
        paragraphs: ["After a Load, Gostman checks the tool definitions with fixed rules, not a model: missing or very short descriptions, duplicate or near-duplicate names, invalid names, malformed input schemas, undescribed parameters and more than 40 tools. When a later Load finds new, removed or changed tools, a warning lists them with the old and new descriptions, because a changed description can carry instructions you have not read."],
      },
      {
        heading: "Sign in with OAuth",
        paragraphs: ["Sign in follows the MCP authorization specification and shows each step as it runs: the WWW-Authenticate challenge, protected resource metadata, authorization server metadata, client registration, the browser sign-in with PKCE, the issuer check and the token exchange. Select a step to see the requests it made, and a failed step opens with a plain explanation of what to change."],
      },
      {
        heading: "Local commands are confirmed",
        paragraphs: ["The first time a stdio command runs, Gostman shows it and asks before starting it, and asks again when the command or its environment changes. Headers become environment variables of the program. The web app, gostman run and agent sessions never start local commands."],
        shot: { file: "screenshots/mcp-stdio.webp", alt: "An MCP request to a local server started with the command storefront-mcp: the server line, the get_product tool, its JSON arguments and the response" },
      },
    ],
    comparison: comparisonOf("MCP", [{ id: "mcp-inspector", name: "MCP Inspector" }, POSTMAN], [
      { feature: "In the browser, no install", gostman: included("Remote servers in the web app"), "mcp-inspector": partial("Local web page started with npx"), postman: POSTMAN_WEB },
      { feature: "Works without an account", gostman: GOSTMAN_ACCOUNT, "mcp-inspector": included("Yes"), postman: POSTMAN_ACCOUNT },
      { feature: "Open source", gostman: GOSTMAN_SOURCE, "mcp-inspector": included("Apache-2.0 and MIT"), postman: POSTMAN_SOURCE },
      { feature: "Streamable HTTP and stdio servers", gostman: included("Both; stdio in the desktop app"), "mcp-inspector": included("Both"), postman: included("Both") },
      { feature: "OAuth sign-in", gostman: included("Each step shown as it runs"), "mcp-inspector": included("Yes"), postman: partial("Auth types; OAuth not named in its docs") },
      { feature: "Saved calls as tests in CI", gostman: GOSTMAN_CI, "mcp-inspector": partial("Scripted CLI calls"), postman: partial("Postman CLI, cli reporter only") },
    ]),
    faq: {
      heading: "Questions about testing MCP servers",
      entries: [
        { question: "How do I test my MCP server, call its tools and run checks in CI?", answer: "Load the server in Gostman, call its tools, read resources and get prompts, then save the calls in a collection with checks such as res.body.isError is false. gostman run sends them in CI, and a tool error fails the run and appears in JUnit reports with the tool's text." },
        { question: "Can I test a remote MCP server in the browser?", answer: `Yes. The web app at ${WEB_APP_ADDRESS} loads Streamable HTTP servers, calls their tools and signs in with OAuth through a pop-up. Local stdio servers need the desktop app.` },
        { question: "Which MCP versions does it support?", answer: "MCP 2026-07-28, and the earlier revisions that start with an initialize handshake: 2025-11-25, 2025-06-18, 2025-03-26 and 2024-11-05. Gostman probes with server/discover and falls back to initialize." },
        { question: "Does it use an AI model to check my tools?", answer: "No. The checks on tool definitions are fixed rules, and nothing is sent to a model." },
        { question: "How is this different from Gostman's own MCP server?", answer: "This page is about testing your MCP server. gostman mcp is the other direction: it lets a coding agent call your API through your collection." },
        { question: "Is it free?", answer: "Yes. Gostman is open source with no account and no paid tier." },
      ],
    },
    links: [
      { label: "MCP servers in the docs", href: `${docPath("protocols")}#mcp-servers` },
      { label: "Sign in with OAuth", href: `${docPath("protocols")}#sign-in-with-oauth` },
      { label: "Use Gostman from a coding agent", href: docPath("agents") },
    ],
  },
  {
    path: "postman-without-account",
    title: "Open a Postman collection without an account | Gostman",
    description: "Postman needs a sign-in to save or open collections. Open the exported file in your browser instead, with no account: requests, folders, environments and tests come across.",
    heading: "Open a Postman collection without an account",
    intro: `You have a Postman collection file and no Postman account, or no wish to sign in. Drop the file into ${WEB_APP_ADDRESS} and send its requests. There is nothing to install and no sign-up.`,
    brands: ["postman"],
    sections: [
      {
        heading: "Open the collection",
        steps: [
          { title: "Get the collection as a file.", text: "It is a .json file, often named something.postman_collection.json. If a colleague has the collection in Postman, they can export it from the collection's menu as Collection v2.1." },
          { title: `Open ${WEB_APP_ADDRESS} and choose Import.`, text: "Drop the collection file, and the environment file if you have one, at the same time." },
          { title: "Read the summary.", text: "It counts the requests, folders and environments and lists any script line that needs a look before you accept the import." },
          { title: "Pick the environment and press Send.", text: "Fill in the values the export left out, such as tokens. Postman tests run as checks on every send." },
        ],
        shot: { file: "screenshots/import.webp", alt: "The Import window of Gostman, where you drop a Postman collection file and read the summary before anything is added" },
      },
      {
        heading: "What Postman does without an account",
        paragraphs: [
          "Signed out, the Postman desktop app opens its lightweight API Client. It sends single requests and keeps a history on your computer. Saving requests to collections and using environments and variables need a workspace, and a workspace needs an account. The older Scratch Pad, which did this offline, is no longer supported.",
        ],
        links: [{ label: "Postman's page on the lightweight API Client", href: "https://learning.postman.com/docs/getting-started/basics/using-api-client/", brand: "postman" }],
      },
      {
        heading: "Where your data goes",
        items: [
          "Desktop app and command line: the file is read on your computer, and requests go straight to your API",
          "Web app: the import and the requests pass through a small hosted function that does not store them, and the collection is kept in your browser",
          "Secret or internal collection? Use the desktop app, which also reaches localhost and private addresses",
        ],
      },
      {
        heading: "From the command line",
        paragraphs: ["gostman import postman_collection.json --out my-api writes the collection as a folder of YAML files, and gostman run my-api sends every request with its tests. Commit the folder and your team has the collection without an account either."],
      },
    ],
    faq: {
      heading: "Questions about Postman without an account",
      entries: [
        { question: "Can I import a collection into Postman without signing in?", answer: "No. Signed out, Postman opens the lightweight API Client, which sends requests but has no collections. To open the collection without an account you need another client that reads the file, such as Gostman." },
        { question: "Do my Postman tests still work?", answer: `Mostly. ${POSTMAN_SCRIPTS_ON_IMPORT}` },
        { question: "Are tokens in the collection imported?", answer: "Fixed values such as a bearer token or an API key come across as plain text, and the import warns you, so move them into secret variables before you commit the folder. OAuth 2.0 tokens do not come across, so sign in again." },
        { question: "Can I go back to Postman later?", answer: "Yes. Export the collection from Gostman as a Postman collection and import that file in Postman." },
        { question: "Is it free?", answer: "Yes. Gostman has no account and no paid tier." },
      ],
    },
    links: [
      { label: "Coming from Postman", href: docPath("coming-from-postman") },
      { label: "Postman alternative", href: "/postman-alternative" },
      { label: "Run a collection with a CSV file", href: "/postman-collection-csv" },
    ],
  },
  {
    path: "postman-collection-csv",
    title: "Run a Postman collection with a CSV file, free | Gostman",
    description: "Run a Postman collection once for every row of a CSV file, in an app or from one command, with an HTML or JUnit report. No paid plan, no account and no Node.js.",
    heading: "Run a Postman collection with a CSV file, for free",
    intro: "Postman's own Collection Runner takes data files from the Solo plan up. Gostman reads the same collection and the same CSV file, runs the collection once per row, and shows which row failed.",
    code: ["gostman import users.postman_collection.json --out users-api", "gostman run users-api --data users.csv"].join("\n"),
    brands: ["postman"],
    sections: [
      {
        heading: "In the command line",
        steps: [
          { title: "Install the command.", text: `On Windows, in PowerShell: ${INSTALL_PS1_COMMAND}. On macOS and Linux: ${INSTALL_SH_COMMAND}. It is one file and needs no Node.js.` },
          { title: "Import the collection once.", text: "gostman import writes a folder with one YAML file per request. The summary lists any script line it could not translate." },
          { title: "Check the CSV file.", text: "The first line holds the column names. A column named id fills {{id}} in the request, as it does in Postman." },
          { title: "Run it.", text: "gostman run users-api --data users.csv sends the collection once per row. It exits with 1 when a check failed, so a pipeline stops." },
        ],
      },
      {
        heading: "Find the row that failed",
        items: [
          "--row-label email names each run by that column, so the report says [iteration 3: ana@example.com] and not only the number",
          "--row 3 runs only row 3 again while you fix it",
          "--reporter html:report.html writes a page to share, and --reporter junit:report.xml a file your CI reads",
          "--parallel sends requests side by side when the order does not matter",
        ],
      },
      {
        heading: "In the app",
        paragraphs: [`Import the collection, open Run requests, choose the data file and start the run. This works in the desktop app and at ${WEB_APP_ADDRESS}, with no sign-in. JSON and Excel (.xlsx) files work as well as CSV.`],
        shot: { file: "screenshots/runner-select.webp", alt: "The Run requests window of Gostman with the requests of a collection selected before a run" },
      },
      {
        heading: "Scripts that read the row",
        paragraphs: ["pm.iterationData.get(\"email\") in a test keeps working after the import. The columns are also ordinary variables, so {{email}} works in the URL, the headers and the body."],
      },
    ],
    faq: {
      heading: "Questions about data files",
      entries: [
        { question: "Does Postman's free plan include CSV data files?", answer: "Not in the Collection Runner. In December 2026 Postman's pricing page lists data-driven testing from the Solo plan, 9 dollars a month billed annually. Check the page, because plans change." },
        { question: "Can Newman do this for free?", answer: "Yes. newman run collection.json -d users.csv is free and needs Node.js. gostman run is one binary, and also has a window to run and edit the same collection." },
        { question: "Is there a limit on rows or runs?", answer: "No. Runs happen on your computer, and Gostman has no plans or quotas." },
        { question: "Which file types can I use?", answer: "CSV with a header row in UTF-8, a JSON array of objects, or the first sheet of an .xlsx file." },
      ],
    },
    links: [
      { label: "Data files in the command line", href: `${docPath("cli")}` },
      { label: "Run API tests in CI", href: "/api-tests-in-ci" },
      { label: "Postman pricing", href: "https://www.postman.com/pricing/", brand: "postman" },
    ],
  },
  {
    path: "signalr-client",
    title: "SignalR test client: call hub methods with no code | Gostman",
    description: "Test an ASP.NET Core SignalR hub without writing a client. Connect to the hub URL, call a method with JSON arguments and watch the messages the server sends, in the browser or on the desktop.",
    heading: "A SignalR test client, with no code to write",
    intro: "A plain WebSocket tool cannot test a SignalR hub, because SignalR negotiates first and wraps every message in its own protocol. Gostman does both: enter the hub address, type a method and its arguments, and read what the hub sends back.",
    sections: [
      {
        heading: "Call a hub method",
        steps: [
          { title: "Enter the hub address.", text: "Use the path you mapped with MapHub, for example ws://localhost:5000/chatHub or wss://example.com/chatHub." },
          { title: "Choose SignalR in the protocol list and connect.", text: "Gostman posts to /negotiate with the request's headers and auth, connects with the token it gets and completes the handshake." },
          { title: "Type the method and its arguments.", text: "For SendMessage(string user, string message), the method is SendMessage and the message is [\"ana\", \"hello\"]. A JSON array is the list of arguments, and any other JSON value is a single one." },
          { title: "Read the log.", text: "Calls from the server appear under their method name, such as ReceiveMessage. Results, stream items and errors appear under the id of your call." },
        ],
      },
      {
        heading: "Hubs that need a sign-in",
        paragraphs: ["The Auth tab and the headers of the request are used for the negotiate call. The desktop app also sends them on the WebSocket itself; a browser cannot. For a hub that reads the token from the address, as SignalR does for browser clients, add access_token to the query."],
      },
      {
        heading: "Good to know",
        items: [
          "Pings are answered, so the connection stays open while you work",
          "{{variables}} work in the address, the arguments and the headers",
          "Save the calls you repeat; they are stored with the request and go into Git with it",
          "The JSON protocol is supported. MessagePack is not, and neither are the long polling and Server-Sent Events transports",
          "Azure SignalR Service, which sends clients on to another address, is not supported yet",
          "For a hub on localhost or a private address, use the desktop app, or run gostman relay next to the web app",
        ],
      },
    ],
    faq: {
      heading: "Questions about testing SignalR",
      entries: [
        { question: "Can I test a SignalR hub with Postman?", answer: "Only by hand. Postman has no SignalR request type, so you open a raw WebSocket, send the handshake {\"protocol\":\"json\",\"version\":1} yourself and end every message with the 0x1E character. Gostman does this for you." },
        { question: "Does it work with a hub on localhost?", answer: "Yes, in the desktop app. The web app sends the negotiate call through a hosted relay that cannot reach your computer, so run gostman relay there or use the desktop app." },
        { question: "Does it support the old ASP.NET SignalR?", answer: "No. It speaks the ASP.NET Core SignalR protocol, which the older ASP.NET version does not use." },
        { question: "Is it free?", answer: "Yes. Gostman has no account and no paid tier." },
      ],
    },
    links: [
      { label: "SignalR in the docs", href: `${docPath("protocols")}#signalr` },
      { label: "WebSocket, Socket.IO and MQTT", href: "/websocket-client" },
    ],
  },
  {
    path: "api-client-cli",
    title: "API client CLI: send, test, mock and load test | Gostman",
    description: "One gostman binary sends saved or ad hoc requests, runs collections with checks, serves a mock server, captures traffic, load tests and scans for secrets. A command line Postman alternative.",
    heading: "An API client for the command line",
    intro: "The gostman binary works with the same collections as the app. Send one request and pipe the result, run a whole collection with its checks, or start a mock server, with no runtime to install.",
    code: "gostman send GET https://api.example.com/users --select '$[0].id'",
    brands: ["github-actions", "docker", "gitlab"],
    sections: [
      {
        heading: "Commands",
        items: [
          "send: one saved or ad hoc request; prints only the body, or one value with --select",
          "tui: browse, edit, send and commit a collection in a terminal screen, with a Git tab",
          "run and flow run: a collection or a flow with its scripts and checks, with exit codes and reports",
          "mock and capture: a local mock server from saved examples or an OpenAPI spec, and a recording proxy",
          "load, scan and lint: a load test, a secret scanner and an OpenAPI linter",
          "import and export: Postman, Insomnia, Bruno, OpenAPI, HAR and more",
        ],
      },
      {
        heading: "A terminal interface",
        paragraphs: [
          "gostman tui opens a collection in the terminal: a tree of requests, the selected request, its response with the checks that ran, and a Git tab for the files that changed.",
        ],
        shot: { file: "screenshots/term-tui-git.webp", alt: "The Git tab of gostman tui with one changed request file and its URL change shown beside it" },
      },
      {
        heading: "Install",
        paragraphs: [
          `Download the gostman-cli archive for your platform from the releases page, or install it with ${GO_INSTALL_COMMAND}.`,
          "Gostman is a free, open source API client with no account and no paid tier.",
        ],
      },
    ],
    links: [{ label: "Command line reference", href: docPath("cli") }, { label: "CI recipes", href: docPath("ci") }],
  },
]
