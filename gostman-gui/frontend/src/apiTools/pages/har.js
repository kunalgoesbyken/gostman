import { HAR_EXAMPLE } from "../harExample.js"

const exampleProps = (mode) => ({ mode, example: HAR_EXAMPLE })

const exportSection = {
  heading: "How to export a HAR file",
  steps: [
    {
      title: "Chrome.",
      text: "Open DevTools (F12 or Ctrl+Shift+I on Windows and Linux, Cmd+Option+I on a Mac) and go to the Network panel. Tick Preserve log, then repeat the steps that fail. Click Export HAR (sanitized)... in the action bar at the top of the panel, or right-click a request and choose Copy, then Save all as HAR (sanitized). The sanitized export leaves out Cookie, Set-Cookie and Authorization headers. To keep them, turn on Settings, Preferences, Network, Allow to generate HAR with sensitive data, then use Export and pick Export HAR (with sensitive data).",
    },
    {
      title: "Firefox.",
      text: "Open the Network Monitor with Ctrl+Shift+E (Cmd+Opt+E on a Mac), or from the Web Developer Tools in the Browser Tools menu. Reload the page so requests are recorded, then right-click any row in the request list and choose Save All As HAR. Copy, then Copy All As HAR, puts the same data on the clipboard instead of saving a file.",
    },
    {
      title: "Safari.",
      text: "Turn on the Develop menu first: open Safari's Settings, go to Advanced and tick Show features for web developers. Open Web Inspector from the Develop menu, go to the Network tab and reload the page. Click Export (or press Command-S) to save the requests as a HAR file.",
    },
  ],
  links: [
    { href: "https://developer.chrome.com/docs/devtools/network/reference", label: "Chrome DevTools: Network reference" },
    { href: "https://firefox-source-docs.mozilla.org/devtools-user/network_monitor/request_list/index.html", label: "Firefox: Network Monitor request list" },
    { href: "https://webkit.org/web-inspector/network-tab/", label: "WebKit: Web Inspector Network tab" },
  ],
}

const privacySection = (extra) => ({
  heading: "Where your HAR file goes",
  paragraphs: [
    `The file is read and processed by JavaScript in your browser tab. Nothing is uploaded, and this page never sends the HAR to Gostman's servers. ${extra}`,
    "Open in Gostman builds an encrypted link. The key and the data are in the part of the link after the # sign, which browsers never send to a server. If the requests are too many for a link, the page downloads a collection file instead.",
  ],
})

const uploadFaq = {
  question: "Is my HAR file uploaded?",
  answer: "No. The file is read in your browser and every step runs there. Open in Gostman uses an encrypted link fragment, which browsers never send to a server, and a collection too large for a link is downloaded as a file instead of being sent anywhere.",
}

const sizeFaq = {
  question: "How large a file can I open?",
  answer: "Up to 50 MB. A bigger file is refused with a message. The list shows the first 1,000 matching entries so a capture with tens of thousands of requests stays responsive, and the filter searches all of them.",
}

const secretsFaq = {
  question: "Does a HAR file contain secrets?",
  answer: "Often. A HAR file can hold cookies, Authorization headers, tokens in URLs and form fields, and full request and response bodies. Chrome's default export leaves out Cookie, Set-Cookie and Authorization headers, but a token in a URL, a form field or a body is a different place. Run the file through the HAR sanitizer before you send it to anyone.",
}

const viewerPage = {
  path: "tools/har-viewer",
  tool: "har",
  props: exampleProps("view"),
  title: "HAR File Viewer Online: Open, Search and Inspect a .har | Gostman",
  description: "Open a HAR file online and read every request: headers, cookies, bodies and timings. Search and filter the list. It runs in your browser, nothing is uploaded.",
  heading: "HAR file viewer",
  blurb: "Open a .har file and read each request, response and timing.",
  intro: "Open, drop or paste a HAR file and see every request in a table with its method, status, address, type, size and time. Click a request to read its headers, query, cookies, body and timings. The file stays in your browser.",
  sections: [
    {
      heading: "How to read a HAR file",
      steps: [
        { title: "Load the file.", text: "Use Open a .har file, drop the file on the box, or paste the text. The page loads a small example first so you can see how it works." },
        { title: "Find the request.", text: "Type in the filter to match the method, status, address or type, for example 404, post or api.example.com. Several words must all match. Hide static assets removes images, fonts, CSS and scripts." },
        { title: "Open it.", text: "Click a row. The Request tab shows headers, query string, cookies and body. The Response tab shows the status, headers, cookies and the body, formatted when it is JSON. The Timings tab shows blocked, dns, connect, ssl, send, wait and receive." },
        { title: "Take it further.", text: "Switch to Sanitize to remove secrets, To curl or To Postman to replay the requests, or use Open in Gostman to send them from the app." },
      ],
    },
    {
      heading: "What the table shows",
      items: [
        "Method, status, host and path, the type of the response, its size and its time. Size is the transferred size when the file has it, and the body size otherwise.",
        "The summary line counts entries, total size and errors. An error is a status of 0 or 400 and above. Total time runs from the first request's start to the last response's end, so requests that ran in parallel are not added up.",
        "A response body appears when the browser saved it in the file. A binary body stored as base64 is noted but not decoded. A text body stored as base64 is decoded.",
      ],
    },
    exportSection,
    privacySection("A large body is shown up to 100,000 characters to keep the page fast."),
  ],
  faq: {
    heading: "Questions",
    entries: [
      uploadFaq,
      { question: "What is a HAR file?", answer: "HAR stands for HTTP Archive. It is a JSON file with a log object that lists every request a browser made, with the request, the response and the timings of each. Browser developer tools can save one from the Network panel." },
      sizeFaq,
      secretsFaq,
      { question: "Why is the status 0 for some requests?", answer: "A status of 0 means the file holds no response for that request, for example because it was blocked, cancelled or failed. The viewer counts these as errors." },
    ],
  },
  related: ["tools/har-sanitizer", "tools/har-to-curl", "tools/har-to-postman-collection", "tools/http-header-inspector", "tools/jwt-decoder"],
}

const sanitizerPage = {
  path: "tools/har-sanitizer",
  tool: "har",
  props: exampleProps("sanitize"),
  title: "HAR Sanitizer: Redact Tokens and Cookies from a HAR File | Gostman",
  description: "Redact a HAR file before you send it to support: cookies, Authorization headers, tokens and password fields are replaced. Runs in your browser, no upload.",
  heading: "HAR sanitizer: redact a HAR file before you share it",
  blurb: "Replace cookies, tokens and passwords in a HAR file with REDACTED.",
  intro: "A HAR file from your browser can carry your session cookies, bearer tokens and passwords. This tool replaces them with REDACTED and shows exactly what it changed, then you download a clean .sanitized.har file. It runs in your browser.",
  sections: [
    {
      heading: "How to redact a HAR file",
      steps: [
        { title: "Load the file.", text: "Open or drop the .har file. The example on this page shows a login, an API call with a bearer token and a cookie, and a POST." },
        { title: "Check the report.", text: "The table counts what was replaced for each kind and lists the names, for example the cookie names or the JSON fields. A preview shows the first entry that changed." },
        { title: "Choose what to drop.", text: "Tick Also drop response bodies if the support team does not need them. That removes the body text of every response and keeps its size and type." },
        { title: "Download and read it.", text: "Download the .sanitized.har file and skim it before you send it. The tool cannot know a secret that has a harmless name and no token shape." },
      ],
    },
    {
      heading: "What gets redacted",
      items: [
        "Cookie and Set-Cookie headers and the cookies lists. The cookie names stay, the values become REDACTED, and Set-Cookie attributes such as Path and HttpOnly stay.",
        "Authorization and Proxy-Authorization headers. The scheme stays, so Bearer or Basic is still visible.",
        "Headers, query parameters, form fields and JSON fields whose name looks sensitive. The check uses the same word list as Gostman's secret scanner: auth, bearer, cookie, credential, key, passw, pwd, secret, session, signature and token, plus a few exact names such as sig, sid, otp and, in a query or form, code.",
        "Values shaped like known tokens anywhere in the file, such as JWTs, the keys and tokens of GitHub, GitLab, Slack, Stripe (live keys), npm, PyPI and Google APIs, AWS access key IDs, private key blocks, and a bearer token written in plain text.",
        "A user name and password written into an address, and the same value when it shows up somewhere else in the file, for example a token echoed back in a response body.",
      ],
    },
    {
      heading: "What stays the same",
      paragraphs: [
        "The output keeps the structure of a HAR 1.2 file: the same entries, the same lists, the same numbers and timings. Only string values change, so the file still opens in the browser tools and in other HAR viewers. A JSON body is rewritten only when something in it was replaced, so bodies without secrets are byte for byte what they were. A rewritten body is re-encoded, so a number too large for JavaScript (over 9,007,199,254,740,991) can lose its last digits. Names, addresses, host names and IP addresses are not treated as secret and stay.",
      ],
    },
    exportSection,
    privacySection("The sanitized file is built in memory and saved by your browser when you click download."),
  ],
  faq: {
    heading: "Questions",
    entries: [
      uploadFaq,
      secretsFaq,
      { question: "Will the sanitized file still be a valid HAR file?", answer: "Yes. Entries, headers, cookies, query strings, bodies and timings keep their place and type. Replaced values become the text REDACTED, and dropped response bodies lose only their text." },
      { question: "What will the sanitizer miss?", answer: "A secret that has an ordinary field name and no known token shape, such as a one-time code in a field called note, a person's name, or an email address. It also does not look inside a binary body stored as base64, and it says how many it skipped. Read the file before you send it." },
      { question: "Why REDACTED and not an empty value?", answer: "The marker keeps the field present, so the person reading the file can see that a cookie or token was sent and which request carried it. Empty values stay empty." },
      sizeFaq,
    ],
  },
  related: ["tools/har-viewer", "tools/har-to-curl", "tools/har-to-postman-collection", "tools/set-cookie-parser", "tools/jwt-decoder"],
}

const curlPage = {
  path: "tools/har-to-curl",
  tool: "har",
  props: exampleProps("curl"),
  title: "HAR to curl: Convert a HAR File to curl Commands | Gostman",
  description: "Turn every request in a HAR file into a curl command. Filter by URL, hide images and CSS, copy one command or the whole script. Runs in your browser.",
  heading: "HAR to curl converter",
  blurb: "One curl command for each request in a HAR file.",
  intro: "Load a HAR file and get one curl command for each request, with the method, address, headers and body. Filter the list, hide static files, then copy a single command or the whole script. Nothing leaves your browser.",
  sections: [
    {
      heading: "How to convert a HAR file to curl",
      steps: [
        { title: "Load the file.", text: "Open, drop or paste a .har file. The page starts with a small example." },
        { title: "Pick the requests.", text: "Type in the filter, for example the API host, and tick Hide static assets to drop images, fonts, CSS and scripts. Repeated identical requests are listed once." },
        { title: "Copy the commands.", text: "Copy one command with its button, or use Copy all as a script for a file that starts with #!/bin/sh. Download .sh saves the same script." },
        { title: "Run or change it.", text: "Open in Gostman turns the same requests into saved requests in folders, one per host, where you can send them and add checks." },
      ],
    },
    {
      heading: "What goes into each command",
      items: [
        "The method, the full address with its query string, every header the browser sent and the request body. A form body that is saved as fields is rebuilt as a url-encoded string.",
        "Left out: HTTP/2 pseudo-headers such as :authority, and Host, Content-Length, Connection, Proxy-Connection, Keep-Alive and Transfer-Encoding, which curl sets itself.",
        "Accept-Encoding is replaced by --compressed, so curl asks for compressed data and decodes it.",
        "Cookie headers are left out unless you tick Include Cookie headers. They can hold session secrets, and a script is easy to paste somewhere by mistake.",
        "Authorization headers are kept, because the request usually fails without them. Run the HAR sanitizer first if the script will be shared.",
      ],
    },
    {
      heading: "Other languages",
      paragraphs: ["To get Python, JavaScript, Go or another language from one request, copy its curl command into the curl converter."],
      links: [
        { href: "/tools/curl-converter", label: "curl converter" },
        { href: "/tools/curl-to-python", label: "curl to Python" },
        { href: "/tools/curl-to-javascript", label: "curl to JavaScript" },
        { href: "/tools/curl-to-go", label: "curl to Go" },
      ],
    },
    exportSection,
    privacySection("The commands are built on this page from the entries you can see."),
  ],
  faq: {
    heading: "Questions",
    entries: [
      uploadFaq,
      { question: "Why is the Cookie header missing from the commands?", answer: "It is off by default because a cookie often is a live session. Tick Include Cookie headers to add it. Chrome's sanitized export leaves cookies out anyway, so your file may not have them." },
      { question: "Why does the command end with --compressed?", answer: "The browser sent an Accept-Encoding header. curl does not decode compressed data unless it asked for it, so the header is replaced with --compressed, which sends curl's own Accept-Encoding and decodes the response." },
      { question: "Why are some requests missing?", answer: "Requests with the same method, address and body are listed once, and the filter and Hide static assets apply. Entries with no request in the file are skipped." },
      sizeFaq,
    ],
  },
  related: ["tools/curl-converter", "tools/har-viewer", "tools/har-sanitizer", "tools/har-to-postman-collection", "tools/curl-to-python"],
}

const postmanPage = {
  path: "tools/har-to-postman-collection",
  tool: "har",
  props: exampleProps("postman"),
  title: "HAR to Postman Collection Converter (v2.1) | Gostman",
  description: "Convert a HAR file to a Postman Collection v2.1, one folder per host. Skip duplicates and static files. Runs in your browser: download it or open it in Gostman.",
  heading: "HAR to Postman collection converter",
  blurb: "Turn a HAR file into a Postman Collection v2.1 file.",
  intro: "Load a HAR file and download a Postman Collection v2.1 with one folder per host. Filter the requests first, hide images and scripts, and nothing is uploaded. You can also open the same requests in Gostman.",
  sections: [
    {
      heading: "How to convert a HAR file to a Postman collection",
      steps: [
        { title: "Load the file.", text: "Open, drop or paste a .har file. The example on this page has two hosts and eight requests." },
        { title: "Choose the requests.", text: "Use the filter and Hide static assets to keep only the API calls. Repeated identical requests are kept once." },
        { title: "Download the collection.", text: "Download collection saves a .postman_collection.json file. In Postman use Import and choose the file." },
        { title: "Or open it in Gostman.", text: "Open in Gostman loads the same folders and requests into the web app, where you can send them." },
      ],
    },
    {
      heading: "What the collection contains",
      items: [
        "The collection is named after the file. It has one folder for each host, including the port when the address has one, and each request is named like GET /v1/orders.",
        "Each request has its method, address, query parameters, headers and body. JSON, XML and text bodies come over as raw bodies, form bodies as urlencoded fields and multipart forms as form-data. A multipart body without saved fields comes over as raw text.",
        "Authorization stays a plain header, as the browser sent it. It is not turned into Postman's auth settings.",
        "Responses are not included as examples. HTTP/2 pseudo-headers and the headers the client sets itself (Host, Content-Length, Connection) are left out, and so are Cookie headers unless you tick Include Cookie headers. The names of the cookies are kept in the request description.",
        "Entries whose address cannot be read are skipped and counted.",
      ],
    },
    exportSection,
    privacySection("The collection file is built on this page and saved by your browser."),
  ],
  faq: {
    heading: "Questions",
    entries: [
      uploadFaq,
      { question: "Which Postman format does it write?", answer: "Postman Collection v2.1, the format described at https://schema.getpostman.com/json/collection/v2.1.0/collection.json. It is the same writer the Gostman app uses for its Postman export." },
      { question: "Are tokens and cookies in the collection?", answer: "Authorization headers are kept, so the requests work. Cookie headers are left out unless you tick Include Cookie headers. If you will share the collection, run the HAR sanitizer on the file first." },
      { question: "Does the collection include the responses?", answer: "No. It holds the requests only: method, address, headers, query and body. Use the HAR viewer to read the responses." },
      sizeFaq,
    ],
  },
  related: ["tools/har-viewer", "tools/har-to-curl", "tools/har-sanitizer", "tools/curl-converter", "tools/openapi-viewer"],
}

export const harFamily = {
  title: "HAR files",
  blurb: "View a HAR file, remove secrets from it, or turn it into curl commands or a Postman collection.",
  pages: [viewerPage, sanitizerPage, curlPage, postmanPage],
}
