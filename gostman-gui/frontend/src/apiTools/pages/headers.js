import { JWT_EXAMPLE } from "./jwt.js"
import { SITE_HOST } from "../../lib/siteLinks.js"

const CHECKED = "December 2026"

export const HEADERS_EXAMPLE = [
  "HTTP/2 200",
  "content-type: application/json; charset=utf-8",
  "date: Fri, 04 Dec 2026 10:15:00 GMT",
  "cache-control: public, max-age=300, stale-while-revalidate=60",
  'etag: "33a64df551425fcc55e4d42a148795d9f25f89d4"',
  "last-modified: Tue, 01 Dec 2026 09:30:00 GMT",
  "vary: Accept-Encoding",
  "strict-transport-security: max-age=31536000; includeSubDomains",
  "x-content-type-options: nosniff",
  "x-frame-options: SAMEORIGIN",
  "server: nginx/1.24.0",
  "x-powered-by: Express",
  "access-control-allow-origin: *",
  "access-control-allow-credentials: true",
  "set-cookie: __Host-sid=a3fWa9c2; Path=/; Secure; HttpOnly; SameSite=Lax",
].join("\n")

export const COOKIES_EXAMPLE = [
  "Set-Cookie: __Host-sid=a3fWa9c2; Max-Age=3600; Path=/; Secure; HttpOnly; SameSite=Lax",
  "Set-Cookie: theme=dark%20mode; Expires=Tue, 12 Jan 2027 08:00:00 GMT; Max-Age=86400; Domain=.example.com; Path=/",
  "Set-Cookie: tracker=1; SameSite=None",
  `Set-Cookie: __Secure-token=${JWT_EXAMPLE.token}; Path=/; HttpOnly`,
].join("\n")

const EXAMPLE = { headers: HEADERS_EXAMPLE, cookies: COOKIES_EXAMPLE }

const SOURCE_LINKS = [
  { href: "https://www.rfc-editor.org/rfc/rfc9110", label: "RFC 9110: HTTP semantics" },
  { href: "https://www.rfc-editor.org/rfc/rfc9111", label: "RFC 9111: HTTP caching" },
  { href: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers", label: "MDN: HTTP headers" },
  { href: "https://fetch.spec.whatwg.org/#http-cors-protocol", label: "Fetch standard: CORS protocol" },
  { href: "https://www.rfc-editor.org/rfc/rfc6797", label: "RFC 6797: HTTP Strict Transport Security" },
  { href: "https://www.w3.org/TR/CSP3/", label: "Content Security Policy Level 3" },
]

const inspectorPage = {
  path: "tools/http-header-inspector",
  tool: "headers",
  props: { mode: "headers", example: EXAMPLE },
  title: "HTTP Header Inspector: Security, Caching and CORS Checks | Gostman",
  description: "Paste HTTP headers or check a URL to see what each header means, which security headers are missing, how caching works and whether CORS is set up right.",
  heading: "HTTP header inspector: read, check and explain headers",
  blurb: "Paste response headers or check a URL for security, caching and CORS problems.",
  intro: "Paste a block of HTTP headers, from curl or your browser's developer tools, and see each header with a plain meaning. The checks list the security headers that are missing, how the response will be cached and whether the CORS headers can work. Pasted headers are read in your browser and are not uploaded.",
  sections: [
    {
      heading: "How to inspect headers",
      steps: [
        { title: "Get the headers.", text: "Run curl -i URL to see them above the body, or curl -sD - -o /dev/null URL to print only the headers of a GET. In Chrome, Edge or Firefox open the Network tab, pick the request and copy the headers. A status line, a request line and folded lines are all fine." },
        { title: "Paste them.", text: "Every header is listed in order, with repeats kept, and a short meaning for the common ones. A redirect chain from curl -iL shows its last response." },
        { title: "Read the checks.", text: "The panel next to the paste box lists security headers as OK, Warning or Missing, then a caching summary and a CORS summary." },
        { title: "Or check a live URL.", text: "Enter an https address and press Check. Gostman's engine sends one GET and the response headers fill the page." },
      ],
    },
    {
      heading: "What the checks look at",
      items: [
        "Strict-Transport-Security: makes browsers use https only. A max-age under a year, or 0, is flagged.",
        "Content-Security-Policy: limits where scripts load from. Missing policies, report-only policies and script rules with 'unsafe-inline', 'unsafe-eval' or a wildcard are flagged.",
        "X-Content-Type-Options: nosniff stops browsers from guessing a content type.",
        "Frame protection: X-Frame-Options (DENY or SAMEORIGIN) or CSP frame-ancestors, so another site cannot frame the page.",
        "Referrer-Policy and Permissions-Policy: how much of the URL is shared and which browser features the page may use.",
        "Server, X-Powered-By and X-AspNet-Version: a version number tells attackers which known bugs to try.",
        "Caching: Cache-Control, Expires, ETag, Last-Modified, Age and Vary, read with the rules in RFC 9111.",
        "CORS: Access-Control-Allow-Origin, -Credentials, -Methods, -Headers, -Expose-Headers and -Max-Age. For example, a * origin together with Allow-Credentials: true is invalid.",
      ],
    },
    {
      heading: "Where your headers go",
      paragraphs: [
        "Pasted headers are parsed and checked in your browser. They are not sent to Gostman or anyone else, and nothing is stored.",
        `Check a URL is different: the address you type is sent to Gostman's engine, which runs as a stateless function on ${SITE_HOST}. It sends one GET request and returns the response headers. Nothing is stored. Private and local addresses are blocked there, so use the paste box for those, or send the request from the Gostman desktop app.`,
        "The engine sends its own default request headers. A site can answer it differently from your browser, for example with no cookies and a different Accept header.",
      ],
    },
    {
      heading: "Open the result in Gostman",
      paragraphs: [
        "When the pasted block looks like request headers, Open request in Gostman creates a request with those headers. It leaves out Host, Content-Length, hop-by-hop headers and HTTP/2 pseudo headers, because the URL and the body decide them. Check a URL has its own button that opens a GET request to that address.",
      ],
    },
    {
      heading: "Sources",
      paragraphs: [
        "The header meanings come from RFC 9110, the MDN HTTP header reference and the Fetch standard for CORS. The caching rules follow RFC 9111, the HSTS check follows RFC 6797 and its preload list requirements, and the CSP check reads the policy as the CSP specification defines it.",
      ],
      links: SOURCE_LINKS,
    },
  ],
  faq: {
    heading: "Questions",
    entries: [
      { question: "Are my headers uploaded?", answer: "Not when you paste them. They are parsed in your browser. Only Check a URL sends something: the address you enter goes to Gostman's stateless engine function, which fetches it and returns the headers without storing anything." },
      { question: "How do I copy response headers from my browser?", answer: "Open developer tools, go to the Network tab, click the request, and in the Headers panel copy the response headers. Firefox has a Raw toggle. You can also right-click the request and copy it as cURL, then run it with -i." },
      { question: "Why does Check a URL show different headers than my browser?", answer: "The engine sends a plain GET with its own default headers and no cookies. Sites often vary the answer by User-Agent, Accept-Encoding, cookies or location. Paste the headers from your browser to see exactly what it got." },
      { question: "Can it check localhost or an internal address?", answer: "Not with Check a URL, because the hosted engine blocks private addresses. Paste the headers instead, or send the request from the Gostman desktop app on your own machine." },
      { question: "Why is Access-Control-Allow-Origin: * with credentials flagged?", answer: "Browsers refuse a credentialed cross-origin request when the origin is *. The server must answer with the exact origin, add Vary: Origin, and send Access-Control-Allow-Credentials: true." },
      { question: "Which security headers should every site send?", answer: "At least Strict-Transport-Security on https, X-Content-Type-Options: nosniff, a frame rule (CSP frame-ancestors or X-Frame-Options) and a Content-Security-Policy. Referrer-Policy and Permissions-Policy are worth adding." },
    ],
  },
  related: ["tools/set-cookie-parser", "tools/jwt-decoder", "tools/curl-converter", "tools/har-viewer"],
  checked: CHECKED,
}

const cookiePage = {
  path: "tools/set-cookie-parser",
  tool: "headers",
  props: { mode: "cookies", example: EXAMPLE },
  title: "Set-Cookie Parser: Check SameSite, Secure and Expiry | Gostman",
  description: "Paste Set-Cookie lines or a Cookie header to see every attribute, the real expiry, the SameSite default and why a browser would reject the cookie.",
  heading: "Set-Cookie parser: see what a cookie really does",
  blurb: "Break a Set-Cookie line into its attributes and see why a browser may reject it.",
  intro: "Paste one or more Set-Cookie lines, or a Cookie request header, and see each cookie split into its name, value and attributes. The tool works out the real expiry and the SameSite default, and warns about the rules that make browsers reject a cookie. Everything is read in your browser and nothing is uploaded.",
  sections: [
    {
      heading: "How to parse a cookie",
      steps: [
        { title: "Copy the cookie.", text: "In developer tools open the Network tab, click a response and copy its Set-Cookie lines. A Cookie header from a request works too." },
        { title: "Paste it.", text: "The Set-Cookie: prefix is optional. Put one cookie on each line. Each cookie gets its own card." },
        { title: "Read the card.", text: "It shows the raw and URL-decoded value, Domain, Path, Max-Age and Expires with the effective expiry, Secure, HttpOnly, SameSite and Partitioned." },
        { title: "Fix the warnings.", text: "Each card lists the rules the cookie breaks, such as SameSite=None without Secure or a __Host- cookie with a Domain." },
      ],
    },
    {
      heading: "Rules the checks apply",
      items: [
        "SameSite=None without Secure is rejected by Chrome and Edge, and by Firefox from version 131.",
        "A cookie named __Secure- needs Secure. A cookie named __Host- needs Secure, Path=/ and no Domain. Browsers match these prefixes without regard to letter case.",
        "A cookie named __Http- needs Secure and HttpOnly, and __Host-Http- needs those plus the __Host- rules. Only newer browsers enforce these two prefixes.",
        "Name and value together over 4096 bytes make the browser ignore the whole Set-Cookie. An attribute value over 1024 bytes is ignored.",
        "A Partitioned cookie must also have Secure.",
        "A cookie name must be an HTTP token. Spaces, quotes, brackets, commas, semicolons and similar characters are not allowed.",
        "Max-Age wins over Expires when both are present. A Max-Age of 0 or less deletes the cookie. With neither, it is a session cookie.",
      ],
    },
    {
      heading: "The SameSite default",
      paragraphs: [
        "When a cookie has no SameSite attribute, Chrome, Edge and Opera treat it as Lax. In that default mode they also send it on a top-level cross-site POST for the first 2 minutes after it was set. Firefox and Safari do not apply Lax by default. In Firefox it exists behind the network.cookie.sameSite.laxByDefault setting.",
        "Because browsers differ, set SameSite yourself on every cookie. Use Lax for most session cookies, Strict where a login should not carry across sites, and None with Secure only for cookies that are meant for cross-site use.",
      ],
    },
    {
      heading: "Where your cookies go",
      paragraphs: [
        "Cookie lines are parsed in your browser. They are not sent to Gostman or anyone else, and nothing is stored. A cookie value that looks like a JWT gets a link to the JWT decoder, which also runs in your browser.",
      ],
    },
    {
      heading: "Sources",
      paragraphs: [
        "The parsing and the size and prefix rules follow the RFC 6265bis draft, the current work on cookies. SameSite defaults, the Secure requirement for SameSite=None and the Partitioned attribute follow the MDN Set-Cookie page and its browser compatibility data. The tool states a browser behaviour only where those sources do.",
      ],
      links: [
        { href: "https://httpwg.org/http-extensions/draft-ietf-httpbis-rfc6265bis.html", label: "RFC 6265bis draft: Cookies" },
        { href: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie", label: "MDN: Set-Cookie" },
        { href: "https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies/Partitioned_cookies", label: "MDN: Partitioned cookies (CHIPS)" },
      ],
    },
  ],
  faq: {
    heading: "Questions",
    entries: [
      { question: "Are my cookies uploaded?", answer: "No. The lines are parsed in your browser and are not sent anywhere or stored. Cookies often hold session IDs, so only paste them somewhere that works like this." },
      { question: "Why is my SameSite=None cookie rejected?", answer: "Chrome, Edge and Firefox 131 and later require Secure on a SameSite=None cookie. Add Secure, and serve the page over https." },
      { question: "Which wins, Max-Age or Expires?", answer: "Max-Age. When a Set-Cookie has both, browsers use Max-Age and ignore Expires. Max-Age counts seconds from the moment the browser receives the cookie, so the effective date depends on when it was received." },
      { question: "What is a __Host- cookie?", answer: "A cookie whose name starts with __Host- is only accepted when it has Secure, Path=/ and no Domain. That ties it to one host, so a sibling subdomain cannot overwrite it." },
      { question: "Why is a big cookie ignored?", answer: "RFC 6265bis tells browsers to ignore a Set-Cookie when the name and value together are more than 4096 bytes. The tool counts bytes, so non-ASCII text counts more than one per character." },
      { question: "Can I parse several cookies at once?", answer: "Yes. Put one Set-Cookie on each line. Do not join several Set-Cookie headers with commas, because a comma also appears inside the Expires date. A single Cookie request header can hold many name=value pairs separated by semicolons." },
    ],
  },
  related: ["tools/http-header-inspector", "tools/jwt-decoder", "tools/curl-converter", "tools/har-viewer"],
  checked: CHECKED,
}

export const headersFamily = {
  title: "Headers and cookies",
  blurb: "Read HTTP headers and cookies, and see what is missing or wrong.",
  pages: [inspectorPage, cookiePage],
}
