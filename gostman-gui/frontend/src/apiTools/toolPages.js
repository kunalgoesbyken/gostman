import { curlFamily } from "./pages/curl.js"
import { harFamily } from "./pages/har.js"
import { headersFamily } from "./pages/headers.js"
import { jwtFamily } from "./pages/jwt.js"
import { openapiFamily } from "./pages/openapi.js"

const families = [harFamily, curlFamily, headersFamily, jwtFamily, openapiFamily].filter((family) => family.pages.length > 0)

export const toolPages = families.flatMap((family) => family.pages)

const byPath = new Map(toolPages.map((page) => [page.path, page]))

const cardOf = ({ path, heading, blurb }) => ({ path, heading, blurb })

export const toolGroups = families.map((family) => ({ title: family.title, blurb: family.blurb, tools: family.pages.map(cardOf) }))

export const relatedTools = (page) => (page.related || []).filter((path) => byPath.has(path) && path !== page.path).map((path) => cardOf(byPath.get(path)))

export const toolsIndexPage = {
  path: "tools",
  title: "Free API Tools: curl to Code, HAR Viewer, JWT Decoder and More | Gostman",
  description: "Free developer tools for APIs: convert curl to code, view and sanitize HAR files, decode JWTs, inspect headers and cookies, and browse OpenAPI specs. No sign-up, and every result opens in Gostman.",
  heading: "Free API tools",
  intro: "Small tools for the jobs that come up while you work with an API: turn a curl command into code, read or clean a HAR file, decode a token, check headers and cookies, and browse an OpenAPI spec. No sign-up, no ads, and each result opens in Gostman as a request you can send.",
}
