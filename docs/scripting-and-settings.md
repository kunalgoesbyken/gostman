# Scripts and checks

This page covers checks and scripts, variables, the desktop network settings and the OAuth 2.0 callback.

## Checks and scripts

The Checks tab of a request holds assertions (`res.status equals 200`, `res.body.user.id is a number`) and pre-request and post-response scripts. Use assertions for checks that fit in one row and a script for anything else. Results appear in the Checks tab of the response, and the runner and `gostman run` apply the same checks.

![A request with four assertion rows and passing checks under the response](../gostman-gui/frontend/src/assets/landing/tests.webp)

Scripts are JavaScript. They run in an isolated worker with no network access of their own and are stopped after 10 seconds, or after the **Time limit (s)** set on the Script tab of **Settings for all collections** (**Collection settings** in a folder workspace), 1 to 120 seconds. A script waits for its timers, so a `setInterval` that is never cleared runs until the time limit stops the script. Folder and outermost scripts run around the request's own: before the request the outermost runs first, after the response the request's own runs first and the outermost last; see [Folder and collection settings](folder-settings.md#how-levels-combine).

### Script API

| Name | What it is |
| --- | --- |
| `req` | The request: `name`, `method`, `url`, `headers` (an object with the headers that are sent: the collection's and each folder's from the Headers tab of their settings, then the request's own, the innermost winning), `body` (parsed when it is JSON) and `timeout` in milliseconds (0 uses the default, -1 means the request is set to **No timeout**; `setTimeout(-1)` turns **No timeout** on for this send). `getBody({ raw: true })` returns the body as the text that is sent, with `{{variables}}` not yet filled in, which is what a signing script should hash. A pre-request script can change it with `setUrl`, `setMethod`, `setHeader(name, value)`, `setHeaders`, `deleteHeader(name)`, `setBody` and `setTimeout(ms)`; `getHeader(name)` ignores case. Setting or deleting a header that comes from a folder or the collection changes it for this send only, the way an own row or a switched-off row with that name would. The desktop app, the web app and `gostman run` show scripts the same headers. `getHost()`, `getPath()` and `getQueryString()` read the URL with variables filled in, and `headerList` offers `get`, `has`, `all`, `toObject`, `add`, `upsert` and `remove`. |
| `res` | The response, in post-response scripts: `status`, `statusText`, `headers` (lower-case names), `body` (parsed when it is JSON, text otherwise), `responseTime` in milliseconds, `size` and `url`. `res(path)` reads a value from the body; see [Response queries](#response-queries). `getSize()` returns `body`, `headers` and `total` bytes, `headerList` reads headers ignoring case, and `setBody(value)` changes the body seen by the rest of the script. |
| `env` | Variables: `get(name)`, `has(name)`, `set(name, value)`, `unset(name)`, `all()` and `clear()`. Values set here are saved into the active environment. Objects are stored as JSON text. `env.name` is the active environment's name and `env.interpolate(text)` replaces `{{name}}` with variable values, including values that refer to other variables and dynamic values such as `{{$guid}}`, which get a fresh value in each call. A dynamic value that a script reads is not the one the request is sent with, so save it in a variable with `env.set` to use the same value in the request. A script gets up to 100 values for each dynamic variable per run; further calls leave the text as written. `{{$file(...)}}`, `{{$base64(...)}}` and names Gostman does not know are never resolved by `interpolate`. `env.get`, `env.has` and `env.all()` read the value the request would use, from any scope; `set`, `unset` and `clear` change the active environment only. `env.session`, `env.collection` and `env.globals` have the same calls, each reading and writing only its own scope: session values, collection variables and the global environment; see [Values set by scripts](variables.md#values-set-by-scripts-and-extract-rules). `env.request` and `env.folder` are read-only (`get(name)`, `has(name)` and `all()`) and list only the variables of the request's own **Vars** tab and of its folders' variables, unmerged, so a script can find out what the request defines without naming each variable. Only enabled rows with a name are listed, in the order of the tab, with the last row winning when a name repeats; `env.folder.all()` goes from the outermost folder to the innermost, and an inner folder's value replaces the outer one for the same name. A name that is a whole number, such as `10`, is listed first, in ascending order, like any JavaScript object. |
| `test(name, fn)` | Records a passing test, or a failing one when `fn` throws. `fn` may be `async`. |
| `expect` | [Chai](https://www.chaijs.com/api/bdd/)'s `expect`, plus `matchSchema(schema)` and its Postman name `jsonSchema(schema)`; see [JSON Schema checks](#json-schema-checks). |
| `console` | `log`, `info`, `warn` and `error`, shown in the console panel and in run output. |
| `sendRequest(request)` | Sends another request and returns its response, up to 50 times per script. Pass the name of a saved request, or `{ method, url, headers, body, timeout }`; `timeout` is in milliseconds and at most 5000; a request sent from a script cannot be set to no timeout, because the script itself stops after its time limit. |
| `setNextRequest(name)`, `skipRequest()`, `stopExecution()` | Change the order of a run: jump to a request by name or `Folder/Name` path, skip this one, or stop. `setNextRequest(null)` ends the current iteration, as in Postman and Bruno; with a data file or several iterations, the next one still runs. Requests that a jump or a stop passed over are reported as skipped, with the request whose script moved the run. A pass through a run may send at most 1000 more requests than it holds; a loop that goes past that, such as a retry that never succeeds, stops the run and fails the request whose script kept jumping. |
| `utils` | `uuid()`, `md5`, `sha1`, `sha256`, `sha512` (`hex` or `base64` output), `hmac(algorithm, key, text)`, `base64`, `hex` and `url` with `encode` and `decode`, `date` (`now`, `timestamp`, `unix`, `format`, `add`) and `random` (`int`, `string`, `pick`). |
| `visualize(template, data)`, `visualize.table(rows)` | Renders an HTML view of the response in its **Visualize** tab. Templates use `{{field}}`, `{{#each list}}`, `{{#if value}}` and `{{#unless value}}`, each with an optional `{{else}}`, and `{{{field}}}` or `{{&field}}` for a value that is not escaped; other values are escaped. The view is sandboxed, so a script or form in an unescaped value does nothing. Any other tag, such as a helper like `{{lookup a b}}`, a partial, `{{#with}}`, `../` or `@first`, stops the script with an error that names the tag. |
| `require(name)` | The bundled modules `lodash` (the whole of lodash 4, a fresh copy for each script; `_.delay`, `_.debounce` and `_.throttle` count as timers, so the script waits for them), `crypto-js`, `uuid`, `moment`, `dayjs`, `ajv` and `chai`. In a trusted folder on the desktop, also `./` and `../` files inside the folder and packages from the `packages/` folder (see [Packages and the vault](#packages-and-the-vault)). |
| `pm` | Postman's script API, so scripts pasted from Postman run as they are; see [Postman and Insomnia scripts](#postman-and-insomnia-scripts). |
| `insomnia` | Insomnia's script API, the same as `pm` plus `insomnia.baseEnvironment`. |
| `bru` | Bruno's script API, so scripts pasted from Bruno run as they are; see [Scripts from Postman and Bruno](#scripts-from-postman-and-bruno). `bru.cookies` reads and changes the cookies sent to this request's URL; `bru.cookies.jar()` reaches only the cookies of localhost and of hosts the collection's requests use, the same hosts `sendRequest` may call. |

### Response queries

`res(path)` reads values from the response body, the way Bruno does:

| Query | Result |
| --- | --- |
| `res("customer.address.city")` | One value along a dotted path. |
| `res("customer.orders.items.amount")` | Paths go through arrays, so this returns every amount as one flat array. |
| `res("customer.orders.items.amount[0]")` | `[n]` picks one item. |
| `res("..amount")` | `..` searches at any depth. |
| `res("..items[?].amount", (item) => item.amount > 20)` | `[?]` filters with the next argument: a function, or an object such as `{ id: 2 }` that items must match. |
| `res("..items..amount[?]", (amount) => amount + 10)` | A function that returns a value other than `true` or `false` maps the items instead. |

A query that finds one value returns it, several values come back as an array, and a path that does not exist returns `undefined`.

### JSON Schema checks

A JSON Schema describes the shape of a value: its type, the fields it must have, the values it may take. Checking a response body against one catches changes that a single assertion misses, such as a field that became `null`, a number sent as text or a field that was renamed.

- In the Assertions view, set the Check to **matches schema**, the Expression to the value (usually `res.body`) and the Expected value to the schema or to a `{{variable}}` that holds it.
- In a script, use `expect(res.body).to.matchSchema(schema)` inside `test()`. `schema` is an object or JSON text. `.not.to.matchSchema(schema)` passes when the value does not match.
- **Add checks from this response** in the response toolbar writes a schema from the last response for you; see [Checks](requests-and-responses.md#checks).

A failed check lists each problem with its place in the value, starting from `$`:

```
$.user.email is missing, but the schema requires it.
$.items[2].price should be a number, but it is the text "12.5".
$.status should be one of "active", "closed", but it is the text "deleted".
```

Supported keywords: `type` (one type or a list, including `null`), `enum`, `const`, `properties`, `required`, `additionalProperties`, `patternProperties`, `propertyNames`, `minProperties`, `maxProperties`, `dependentRequired`, `dependentSchemas`, `items`, `prefixItems`, `additionalItems`, `contains`, `minContains`, `maxContains`, `minItems`, `maxItems`, `uniqueItems`, `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `multipleOf`, `minLength`, `maxLength`, `pattern`, `allOf`, `anyOf`, `oneOf`, `not`, `if`, `then`, `else`, and `$ref` to a place in the same schema such as `#/$defs/user` or `#/definitions/user`. OpenAPI's `nullable: true` and Swagger's `x-nullable: true` allow `null`. `format` is checked for `date-time`, `date`, `time`, `email`, `uuid`, `uri`, `ipv4`, `ipv6` and `hostname`; other formats are accepted as they are. A `$ref` to another file cannot be followed in a schema you paste. The same checker runs in the app, in the runner, in `gostman run` and behind the bundled `ajv` module.

### Examples

Fail the test when a field is missing or has the wrong type:

```js
test("the user has an id and an email", () => {
  expect(res.body).to.have.property("id").that.is.a("number")
  expect(res.body.email).to.match(/@/)
})
```

Validate the whole body against a JSON Schema:

```js
test("matches the schema", () => {
  expect(res.body).to.matchSchema({
    type: "object",
    required: ["id", "title", "completed"],
    properties: { id: { type: "number" }, title: { type: "string" }, completed: { type: "boolean" } },
  })
})
```

Scripts that use Ajv, `const validate = new (require("ajv"))().compile(schema)`, keep working; `validate.errors` has Ajv's fields.

![The Checks tab of a request with assertion rows, and under the response the Checks tab listing each check that passed](../screenshots/checks-tab.webp)

## Packages and the vault

In a trusted workspace folder, `require("@team/utils")` and `pm.require("@team/utils")` load `packages/@team/utils` from the workspace: the file named by `main` in its `package.json`, else `index.js` or `index.json`. A name without a scope, such as `require("helpers")`, loads `packages/helpers`. Files inside a package can `require` each other with `./` paths and can require other packages by name. The bundled modules win over a package of the same name, and a name cannot contain `..`. The `packages/` folder is committed with the rest of the workspace, so the team shares it through Git. Postman's hosted package library is not reachable; copy the package source into the folder.

`await pm.vault.get("name")` returns the value of the variable `name`, or of `vault:name` when there is no variable `name`, and `await pm.vault.set("name", value)` writes it to the active environment and marks it secret, so its value is not written to workspace files or exports. `pm.vault.unset("name")` removes it. A Postman vault is never part of an export. Importing a collection that uses `{{vault:name}}` adds a secret collection variable named `vault:name` with no value for each reference, and the import summary names them; type the value into it, or pass it with `--var vault:name=...`. A `pm.vault.get` that has no such reference in the collection needs a secret variable created by hand.

Sign a request in a pre-request script:

```js
const timestamp = String(utils.date.unix())
const signature = utils.hmac("sha256", env.get("API_SECRET"), `${req.method}\n${req.url}\n${timestamp}`)
req.setHeader("X-Timestamp", timestamp)
req.setHeader("X-Signature", signature)
```

Fetch a token once, before the first request that needs it:

```js
if (!env.has("access_token")) {
  const login = await sendRequest("Log in")
  env.session.set("access_token", login.body.access_token)
}
```

`env.session.set` keeps the token in memory for the session. `env.set` would write it into the active environment, which in a workspace folder is a YAML file that is committed, so a new token would show up in `git diff` after every login.

Keep polling until a job finishes, in a run:

```js
if (res.body.state !== "done") setNextRequest("Jobs/Get job status")
```

A loop like this needs a way to end. Count the attempts in a session value and stop after a few, or the run stops itself once it has sent 1000 requests more than it holds.

Show a list as a table:

```js
visualize.table(res.body.map(({ id, title, completed }) => ({ id, title, completed })))
```

### Scripts from Postman and Bruno

Scripts imported from Postman or Bruno keep working for the common `pm.*` and `bru.*` calls, which the importer rewrites to the names above. Every Postman call that is rewritten is listed in [Coming from Postman](coming-from-postman.md#scripts). Postman's `pm.response.to.have.jsonSchema(schema)` becomes `expect(res.body).to.have.jsonSchema(schema)`, and `pm.expect(value).to.have.jsonSchema(schema)` keeps working. Variable calls keep their scope: `pm.variables` and `bru.setVar` become `env.session`, except `pm.variables.get`, `has` and `toObject`, which become `env.get`, `env.has` and `env.all()` and read every scope, `pm.collectionVariables` and `bru.setCollectionVar` `env.collection`, `pm.globals` and `bru.setGlobalEnvVar` `env.globals`, and `pm.environment` `env`. `bru.setEnvVar` writes a session value unless it passes `{ persist: true }`, which writes `env`, as Bruno keeps an unsaved environment change in memory. `bru.getProcessEnv(name)` reads `{{process.env.NAME}}` from the `.env` file, then the variable `name`, `bru.interpolate` becomes `env.interpolate`, `bru.runRequest("Folder/Name")` sends the saved request with that name, and responses from `bru.sendRequest` and `bru.runRequest` keep Bruno's `data` field next to `body`. `res("path")` queries, `bru.cookies` (including `bru.cookies.jar()`) and Bruno's `req` and `res` methods such as `req.setTimeout`, `req.getName` and `res.headerList` work as written. JetBrains HTTP Client handlers in `.http` files are rewritten the same way: `client.test`, `client.assert`, `client.global`, `request.variables` and `response.body` become `test`, `expect`, `env`, `env.session` and `res.body`, see [.http files](import-export-and-specs.md#http-files). Calls with no equivalent are kept as written and listed in the import summary.

Scripts pasted from Bruno without importing run too: `bru` has the same calls, with Bruno's names. Calls that need something Gostman does not have are listed in the import summary and kept as written: `bru.cwd()`, `bru.getCollectionName()`, `bru.getSecretVar`, the OAuth 2 credential calls, `bru.getTestResults()`, `bru.getAssertionResults()`, `bru.runner.iterationIndex`, `bru.runner.totalIterations`, `req.setMaxRedirects`, `req.onFail`, `req.getAuthMode()`, `req.getTags()`, `req.getPathParams()`, `req.getExecutionMode()` and `req.disableParsingResponseJson()`. Bruno's variable calls keep their scope: `bru.setVar` writes a session value, `bru.setEnvVar` a session value or, with `{ persist: true }`, the active environment, `bru.setGlobalEnvVar` the global environment.

### Postman and Insomnia scripts

The same globals exist in the app and in `gostman run`, the runner and the MCP server: `URL` (with `searchParams`, `URL.canParse`), `URLSearchParams`, `structuredClone`, `TextEncoder` and `TextDecoder` (`utf-8`, `utf-16le`, `latin1`), `performance.now()` and `performance.timeOrigin`, `queueMicrotask`, `AbortController`, `AbortSignal`, `Event`, `EventTarget`, `DOMException`, `Blob`, `WeakRef`, `FinalizationRegistry`, `crypto.getRandomValues`, `reportError`, `self`, `Object.groupBy` and `Map.groupBy`, and a small `Intl` (`NumberFormat`, `DateTimeFormat`, `Collator`, `PluralRules`, `ListFormat`, `RelativeTimeFormat`). `Number`, `BigInt` and `Date` `toLocaleString` and `localeCompare` with `numeric` or `sensitivity` give the same text in both. In `gostman run` numbers and dates are formatted in English (`en`, `en-US` and the other English locales for numbers; `en` and `en-US` for dates) and a time zone must be `UTC` or left out; any other locale or zone throws a `RangeError` that says so, instead of printing something different from the app. Not available in `gostman run`, so a script that uses them works only in the app: `Headers`, `FormData`, `Request`, `Response`, `crypto.subtle`, `WebAssembly`, `Atomics`, `SharedArrayBuffer`, `Float16Array`, regular expressions with `\p{...}` and host names written as numbers such as `http://0x7f.1/`. `fetch`, `XMLHttpRequest` and `WebSocket` are blocked in both places; send requests with the request itself or `sendRequest`.

`pm` and `insomnia` exist at run time, so a snippet copied from Postman's or Insomnia's documentation runs without being imported. They are thin layers over the names above and run the same in the app, the runner and `gostman run`.

| Name | What it does |
| --- | --- |
| `pm.environment`, `pm.variables`, `pm.collectionVariables`, `pm.globals` | `get`, `set`, `has`, `unset`, `clear`, `toObject` and `replaceIn`. `pm.environment` reads and writes the active environment, `pm.collectionVariables` the collection variables and `pm.globals` the global environment, each only its own scope, so `pm.environment.clear()` leaves the other scopes alone. `pm.variables.get`, `has` and `toObject` return the value the request would use, from any scope, and its `set`, `unset` and `clear` change session values. `pm.environment.name` is the environment's name. |
| `pm.iterationData` | `get`, `has` and `toObject` for the values of the current data row. |
| `pm.request` | `url` (`toString()`, `getHost()`, `getPath()`, `getQueryString()`, `getPathWithQuery()`, `getRemote()`, the parts `protocol`, `host` (a list such as `["api", "example", "com"]`), `port` (a string, empty when there is none), `path` (a list of the segments) and `hash`, all read from the address with variables filled in, `update(url)` and `query` with `get`, `has`, `all`, `toObject`, `add`, `upsert`, `remove` and `clear`; assigning a string replaces the URL), `method`, `name`, `headers` (`get`, `has`, `all`, `toObject`, `add`, `upsert`, `remove`), `addHeader`, `upsertHeader`, `removeHeader`, and `body` with `mode`, `raw`, `toString()` and `update(text or { raw })`. Changes in a pre-request script are sent. |
| `pm.response` | `code`, `status`, `headers`, `responseTime`, `responseSize`, `json()`, `text()`, `reason()` and `size()`, in post-response scripts. |
| `pm.response.to` | `to.have.status(code or text)`, `to.have.header(name, value)`, `to.have.body(text, RegExp or object)`, `to.have.jsonBody(path, value)`, `to.have.jsonSchema(schema)`, `to.be.json`, `to.be.withBody`, `to.be.ok`, `to.be.success`, `to.be.info`, `to.be.redirection`, `to.be.clientError`, `to.be.serverError`, `to.be.error`, `to.be.accepted`, `to.be.withoutContent`, `to.be.badRequest`, `to.be.unauthorized`, `to.be.forbidden`, `to.be.notFound` and `to.be.rateLimited`, with `.not`. `pm.expect(pm.response).to.have.status(200)` works too. |
| `pm.cookies` | The cookies sent to this request's URL, with `get`, `has` and `toObject`; `pm.cookies.jar()` has `set`, `get`, `getAll(url, options, callback)`, `unset` and `clear`, which take a callback and also return a promise. The `http: false` option of `getAll` leaves out HttpOnly cookies; `secure` is not read. |
| `pm.info` | `eventName` (`prerequest` or `test`), `requestName`, `iteration` (from 0) and `iterationCount`. |
| `pm.sendRequest(request, callback)` | A URL or `{ url, method, header, body }` with a `raw`, `urlencoded`, `formdata` or `graphql` body. A `formdata` body is sent as a multipart form of its text rows; a row with `disabled: true` is skipped, and a row of type `file` or a `file` body fails with an error, because a script cannot send files. Pass a callback `(error, response)` or `await` the promise; the script waits for callbacks before it ends. The response has the same fields as `pm.response`. |
| `pm.test(name, fn)`, `pm.test.skip`, `pm.expect` | `test`, a skipped test that is not run, and `expect`. `test.skip` works on `test` too. |
| `pm.visualizer.set(template, data)` | `visualize(template, data)`. |
| `pm.execution.setNextRequest(name)`, `pm.execution.skipRequest()`, `pm.setNextRequest(name)` | Change the order of a run. |

`insomnia` has the same members: `insomnia.environment`, `insomnia.baseEnvironment` and `insomnia.collectionVariables` (both collection variables), `insomnia.variables` (reads every scope, writes session values), `insomnia.globals`, `insomnia.request`, `insomnia.response`, `insomnia.sendRequest`, `insomnia.test`, `insomnia.expect` and `insomnia.execution`.

Not available: the legacy `postman.*` and `tests[...]` globals. A script that declares one of the names of the script API, such as `pm`, `insomnia`, `req`, `res` or `env`, with `const` or `let` fails to start; rename the variable.

## Variables

Define variables in an environment, a folder, the collection or a request, and reference them anywhere with `{{name}}`. [Variables](variables.md) covers scopes, secrets, dynamic values and extraction.

## Network settings (desktop)

**Network**, at the bottom left of the window, opens the proxy and certificate settings: use the system proxy, none, or a custom HTTP, HTTPS or SOCKS5 proxy with a bypass list; add a CA certificate (PEM or DER); and attach client certificates to hosts. A client certificate is a PEM file with its key file, a PEM file that holds both, or a PFX/P12 file. Keys and PFX files may be protected by a passphrase, which is kept in the system keychain. See [Network settings](secrets-and-network.md#network-settings) for every option.

## OAuth 2.0 callback

For the authorization code and implicit grants, register the Callback URL shown in the Auth tab with your provider. The desktop app listens on `http://localhost:9876/callback` by default; you can change it in the Callback URL field to another `http://localhost` address with a port. The web version always uses `/oauth-callback` on its own origin, and the field cannot be edited there.
