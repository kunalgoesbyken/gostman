import { docPath } from "../../docs/manifest"
import { ISSUES_URL, RELEASES_URL, REPOSITORY_URL, SEEDFALL_URL } from "../../lib/siteLinks"

const internal = (label, href) => ({ label, href })
const guide = (path, label) => internal(label, `/${path}`)
const external = (label, href, brand) => ({ label, href, brand, external: true })

export const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      internal("Web app", "/web"),
      external("Download", RELEASES_URL),
      internal("Features", "/features"),
      internal("AI agents", "/ai-agents"),
      internal("Command line", docPath("cli")),
      internal("VS Code extension", docPath("vscode")),
    ],
  },
  {
    title: "Docs",
    links: [
      internal("Getting started", docPath("getting-started")),
      internal("First collection", docPath("tutorial-first-collection")),
      internal("Tests in CI", docPath("tutorial-ci")),
      internal("Variables", docPath("variables")),
      internal("Troubleshooting", docPath("troubleshooting")),
      internal("All documentation", docPath("")),
    ],
  },
  {
    title: "Guides",
    links: [
      guide("api-tests-in-ci", "API tests in CI"),
      guide("api-client-mcp-server", "MCP server for agents"),
      guide("online-api-tester", "Test an API online"),
      guide("postman-without-account", "Postman without an account"),
      guide("postman-collection-csv", "Postman collection with CSV"),
      guide("grpc-client", "gRPC client"),
      guide("websocket-client", "WebSocket client"),
      guide("signalr-client", "SignalR client"),
      guide("graphql-client", "GraphQL client"),
      guide("mcp-client", "MCP client"),
      guide("api-client-cli", "API client for the terminal"),
      guide("terminal-api-client", "Terminal API client"),
    ],
  },
  {
    title: "Free tools",
    links: [
      guide("tools/har-viewer", "HAR viewer"),
      guide("tools/har-sanitizer", "HAR sanitizer"),
      guide("tools/curl-converter", "curl converter"),
      guide("tools/jwt-decoder", "JWT decoder"),
      guide("tools/set-cookie-parser", "Set-Cookie parser"),
      guide("tools/openapi-viewer", "OpenAPI viewer"),
      guide("tools", "All tools"),
    ],
  },
  {
    title: "Alternatives",
    links: [
      guide("postman-alternative", "Postman alternative"),
      guide("bruno-alternative", "Bruno alternative"),
      guide("insomnia-alternative", "Insomnia alternative"),
      guide("thunder-client-alternative", "Thunder Client alternative"),
      guide("hoppscotch-alternative", "Hoppscotch alternative"),
      guide("yaak-alternative", "Yaak alternative"),
      guide("posting-alternative", "Posting alternative"),
      guide("slumber-alternative", "Slumber alternative"),
      guide("atac-alternative", "ATAC alternative"),
      internal("Coming from Postman", docPath("coming-from-postman")),
      internal("Coming from Bruno", docPath("coming-from-bruno")),
      internal("Coming from Insomnia", docPath("coming-from-insomnia")),
    ],
  },
  {
    title: "Project",
    links: [
      internal("About", docPath("project")),
      internal("Contact", `${docPath("project")}#reporting-a-problem`),
      internal("Privacy", `${docPath("getting-started")}#what-gostman-connects-to`),
      external("Licence (MIT)", `${REPOSITORY_URL}/blob/main/LICENSE`),
      external("Source on GitHub", REPOSITORY_URL, "github"),
      external("Report an issue", ISSUES_URL),
      external("Releases", RELEASES_URL),
      external("seedfall", SEEDFALL_URL, "seedfall"),
    ],
  },
]
