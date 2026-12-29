export const docSections = [
  {
    title: "Start",
    aliases: ["where-to-start", "learn"],
    docs: [
      { file: "README.md", label: "Introduction" },
      { file: "getting-started.md" },
      { file: "free-features.md", label: "What is free", comparison: true, keywords: ["pricing", "price", "cost", "paid", "plans"] },
      { file: "coming-from-postman.md", keywords: ["postman", "newman"] },
      { file: "coming-from-bruno.md", keywords: ["bruno"] },
      { file: "coming-from-insomnia.md", keywords: ["insomnia"] },
      { file: "gostman-vs-postman.md", label: "Gostman vs Postman", keywords: ["compare", "comparison", "alternative", "postman", "difference", "versus"] },
      { file: "gostman-vs-bruno.md", label: "Gostman vs Bruno", keywords: ["compare", "comparison", "alternative", "bruno", "difference", "versus"] },
      { file: "gostman-vs-insomnia.md", label: "Gostman vs Insomnia", keywords: ["compare", "comparison", "alternative", "insomnia", "difference", "versus"] },
      { file: "tutorial-first-collection.md" },
      { file: "tutorial-ci.md" },
    ],
  },
  {
    title: "Requests",
    aliases: ["send-requests"],
    docs: [
      { file: "requests-and-responses.md", outline: true, aliases: { tests: "checks" } },
      { file: "protocols.md", outline: true, aliases: { "load-the-tools": "load-the-server" } },
    ],
  },
  {
    title: "Variables and secrets",
    aliases: ["settings-and-security"],
    docs: [
      { file: "variables.md", outline: true },
      { file: "secrets-and-network.md", label: "Secrets and network", outline: true },
    ],
  },
  {
    title: "Testing and automation",
    aliases: ["test-and-automate"],
    docs: [
      { file: "scripting-and-settings.md", label: "Scripts and checks", description: "Add checks to a request without code, or write pre-request and post-response scripts in JavaScript. The script API, extraction rules and variables.", aliases: { "tests-and-scripts": "checks-and-scripts" }, keywords: ["tests", "assertions"] },
      { file: "runner-load-and-scan.md", label: "Run, load test and scan", description: "Run a whole collection with data files, load test one request, scan for leaked secrets and schedule runs, in the Gostman app." },
      { file: "flows.md", outline: true, keywords: ["workflow", "chain", "retry", "scenario", "branch", "loop", "parallel", "concurrent", "inputs", "outputs"] },
      { file: "ci.md", label: "CI", outline: true },
      { file: "seedfall.md", label: "Fault testing with seedfall", keywords: ["chaos", "fault injection", "crash", "partition", "durability", "simulation", "deterministic", "seedfall"] },
    ],
  },
  {
    title: "Collections and Git",
    aliases: ["your-data"],
    docs: [
      { file: "collections-and-git.md", label: "Collections, tabs and Git", outline: true },
      { file: "folder-settings.md", label: "Folder settings", description: "Set auth, headers, variables and scripts once on a folder or collection, and every request below it uses them." },
      { file: "workspaces-and-mock.md", label: "Folders, mock and capture" },
      { file: "import-export-and-specs.md", label: "Import, export and OpenAPI", outline: true },
      { file: "sharing-and-docs.md", label: "Sharing and docs" },
    ],
  },
  {
    title: "Agents and AI",
    docs: [{ file: "agents.md", label: "Coding agents (MCP)" }, { file: "vscode.md", label: "VS Code extension" }, { file: "ai.md", label: "AI features" }],
  },
  {
    title: "Reference",
    docs: [
      { file: "cli.md", outline: true, description: "Every gostman command and flag: send and run requests, reports for CI, load tests, mock servers, imports, exports and the terminal UI.", keywords: ["cli", "terminal", "command"] },
      { file: "self-hosting.md", outline: true, keywords: ["self-host", "self-hosted", "docker", "on-premise", "own server", "vercel", "deploy", "intranet"] },
      { file: "preferences-and-shortcuts.md", label: "Preferences and shortcuts", outline: true },
      { file: "benchmarks.md", label: "Speed and memory", keywords: ["benchmark", "performance", "speed", "fast", "memory", "ram", "startup", "cold start", "large response", "5000 requests", "compare postman bruno yaak"] },
      { file: "accessibility.md", keywords: ["a11y", "screen reader", "keyboard", "contrast", "reduced motion", "high contrast", "wcag", "voiceover", "nvda"] },
    ],
  },
  {
    title: "Help",
    docs: [{ file: "guides.md" }, { file: "troubleshooting.md", aliases: { "tests-and-runs": "checks-and-runs" }, keywords: ["localhost", "error", "problem"] }, { file: "translating.md", label: "Translating", keywords: ["language", "translation", "localization", "i18n", "weblate"] }, { file: "project.md", label: "About the project", keywords: ["maintainer", "license", "licence", "releases", "security", "vulnerability", "fork", "roadmap"] }],
  },
]

export const HOME_FILE = "README.md"

export const docFiles = docSections.flatMap((section) => section.docs.map((doc) => doc.file))

export const docSlug = (file) => (file === HOME_FILE ? "" : file.replace(/\.md$/, ""))

export const docPath = (slug) => (slug ? `/docs/${slug}` : "/docs")

export const docOutputFile = (slug) => (slug ? `docs/${slug}/index.html` : "docs/index.html")
