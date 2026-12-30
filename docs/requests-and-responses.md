# Requests and responses

This page covers the request editor and the response viewer in Gostman: the request bar, the request tabs, variables in inputs, the response tabs, history, the cookie jar, saved examples and code generation. It describes the desktop app and the web app, which share one interface, and marks the places where they differ.

![A POST request to a login URL with a JSON body, and the pretty-printed JSON response below it](../gostman-gui/frontend/src/assets/landing/rest.webp)

## Open requests

Each request opens in a tab above the editor.

- A small dot on a tab means the request has unsaved changes.
- Double-click a tab to keep it open. A tab shown in italics is a preview tab.
- Middle-click a tab to close it, or right-click it for a menu.
- Drag a tab to reorder it. The plus button next to the tabs creates a request.

## The request bar

The request bar sits above the request tabs.

| Control | What it does |
| --- | --- |
| Request name | A text field. Until you name the request it shows, in a lighter colour, the name the tab has, for example `GET /api/item/7` once the address is typed; what you type becomes the name. |
| Protocol | HTTP, GraphQL, gRPC, WebSocket, Server-Sent Events, Socket.IO, MQTT, SOAP, MCP, SignalR, TCP, UDP or NATS. Choosing one rewrites the request for it, for example the address scheme and the method, stops a send that is still running and clears the response, so a response is never shown under another protocol. The list is locked while a WebSocket, Socket.IO or MQTT session or a live gRPC stream is open: disconnect or cancel it first. A "Detected" chip appears when the protocol changes because of what you typed or pasted rather than your choice. In the web app the list leaves out TCP, UDP and NATS, which only the desktop app sends. A saved or imported request that uses one still opens with its protocol marked "(desktop)" and explains that only the desktop app sends it. |
| HTTP method | Shown for HTTP, Server-Sent Events and SOAP: GET, POST, PUT, DELETE, PATCH, HEAD, OPTIONS or QUERY. |
| Request URL | Accepts `{{variables}}`. Pasting a curl command fills the request from it, see [Pasting curl commands](#pasting-curl-commands). Press Enter to send. |
| Send | Sends the request. While a request is running the button becomes Cancel. |
| Save | Saves the request. A new request that still has the name New request is named from its method and path when you first save it, for example `GET /api/item/7`; a name you typed stays. A tab that has not been saved shows that same name, and the tab you rename keeps the name you gave it. Next to the method tag the tab shows the name without the method (`/api/item/7`); hovering it and the close message give the full name. |
| Code | Opens the code generator. See [Code generation](#code-generation). |
| Load test | Desktop app only, and not shown for gRPC and MCP requests. Opens the Load test dialog for this request. See [Load test](runner-load-and-scan.md#load-test). |

When the URL is a WebSocket address, the protocol list shows WebSocket (or GraphQL for GraphQL subscriptions) and the Send button is labelled Connect; while the connection is open it becomes Disconnect. Send and Save show their keyboard shortcuts in their tooltips; see [Preferences, shortcuts and the command palette](preferences-and-shortcuts.md).

### Pasting curl commands

A curl command pasted into the address bar fills the method, URL, headers, body, basic auth, cookies and timeout. `--max-time 0` means no timeout, as it does in curl. Options with no counterpart, such as `-o` or `--proxy`, are ignored.

- **Copy as cURL** from Chrome, Edge and Firefox pastes as it was copied, in the bash form and in the Windows (cmd) form with `^` escapes. The command may start with `curl`, `curl.exe` or a path to curl, and may span lines ending in `\`, `^` or a PowerShell backtick.
- Short flags can be bundled: `-sX GET` and `-LfX POST` read each letter on its own, and every curl option that takes a value is known, so its value never ends up in the URL.
- The method is the one given with `-X`. Without it, `-d`, `--data*`, `--json` and `-F` make a POST even with an empty value, `-T` a PUT, and `-G` a GET with the data moved into the query.

- `-F name=@path` becomes a Multipart file row that reads the file from disk, keeping `;type=` and `;filename=`, and `-F name=<path` a text row filled from the file. `--form-string` and `--data-raw` keep a leading `@` as text.
- `-d @path`, `--data-binary @path` and `--json @path` become a body of `{{$file(path)}}`, see [Reading files](variables.md#reading-files).
- When the command reads files, through these or a `{{$file(...)}}` placeholder of its own, a prompt lists the paths before anything is filled in. **Paste with file reads** keeps them, **Paste without file reads** fills in the rest and leaves the file parts empty, and **Cancel** leaves the request as it was. The files are read only when the request is sent, and only where file reads are allowed: the desktop app reads them, the web app does not.

## Request tabs

The row below the request bar holds the tabs. Only the tabs that apply to the kind of request are shown, and a protocol's own tab comes first:

- HTTP: Params, Headers, Body, Auth, Vars, Extract, Checks, Settings.
- GraphQL (method GRAPHQL): GraphQL, Params, Headers, Auth, Vars, Extract, Checks, Settings.
- gRPC (method GRPC): gRPC, Headers, Auth, Vars, Extract, Checks, Settings.
- WebSocket, Socket.IO and MQTT (a `ws://` or `wss://` URL, or `mqtt://` and `mqtts://` for MQTT in the desktop app): WebSocket, Params, Headers, Auth, Vars, Settings. With the method GRAPHQL the GraphQL tab follows WebSocket.
- MCP: MCP, Params, Headers, Auth, Vars, Extract, Checks, Settings. A local `stdio:` server has no Params or Auth tab.

A tab that does not apply stays visible while it still holds something, for example a GraphQL query on a request whose method is now POST, so nothing you entered is hidden. A count or a dot on a tab shows that it has content. When the row is too narrow, the tabs that do not fit move into a More menu; the selected tab always stays in the row.

| Tab | Purpose |
| --- | --- |
| Params | Query parameters |
| Headers | Request headers |
| Body | The request body |
| Auth | Authentication |
| Vars | Variables for this request |
| Extract | Rules that copy response values into variables |
| Checks | Assertions and scripts |
| Settings | Timeout, redirects, TLS, cookies, streaming, tags and description |

The bookmark button at the right end of the tab row opens the saved [examples](#examples) of the request.

### Params and Headers

Params and Headers use a table with a checkbox, a name and a value for each row. Clear the checkbox ("Send this row") to keep a row without sending it. The remove button deletes a row, and the empty row at the bottom adds a new one. Names and values accept `{{variables}}`.

- The Params rows mirror the query string in the URL. Unchecked rows are kept in the table but not sent. The query you typed in the URL is sent exactly as written, in the same order: a row replaces the parameter of the same name where it stands, and a row with a new name is added at the end. Parts that other tools read differently, such as `a=1;b=2`, are not changed.
- Header names and values suggest as you type. Click a header name field, or start typing, and a list shows the usual request headers with the best match first: names that start with what you typed, then names that contain it, each group with the common ones on top. For a well-known header the value field suggests values too: media types for `Content-Type`, `Accept` values, `Cache-Control` directives, `Authorization` schemes (`Bearer `, `Basic `), `Accept-Encoding` and more. Use the arrow keys with Enter or Tab to pick one, and Esc to close the list; anything you type that is not in the list stays as you wrote it. The list also works in folder and collection headers, and typing `{{` in a value still lists your variables.

  ![The Headers table with "con" typed in the first row and a list of Content-Type, Content-Length, Connection and other matching header names under it](../screenshots/header-suggestions.webp)
- Gostman sends `User-Agent: Gostman/<version>` unless a header of the request, a folder or an auth setting sets one. The web app's proxy sends `Gostman` without a version.
- The Headers tab shows a count of headers inherited from folders or the collection, and lists them under **Inherited** below the table with the folder they come from. Click the folder name to open its settings. An inherited header that a row of the request replaces is marked **Replaced**, and one that an unchecked row with the same name stops is marked **Switched off**. See [Folder and collection settings](folder-settings.md).

#### Bulk edit

**Bulk edit**, under the table, turns the rows into text you can paste or edit in one go, one row per line:

```text
Accept: application/json
Authorization: Bearer {{token}}
// X-Debug: 1
```

![The Headers tab in bulk edit: four headers as name: value lines, the last one starting with // so it is not sent](../screenshots/bulk-edit.webp)

- The name ends at the first colon, and spaces around the name and the value are dropped.
- A line that starts with `//` or `#` is kept without being sent, like an unchecked row; switching back to text writes it with `//`.
- Blank lines are ignored. **Edit as table** switches back.
- Typing `{{` suggests variable names, as in the table.

Bulk edit works the same way for Vars, Form URL-encoded bodies and folder headers. It is not offered for Multipart bodies, because a file row cannot be written as text, and rows with a colon in the name or spaces at the start or end of a name or value can only be edited in the table.

### Body

Choose a body type with the buttons at the top of the Body tab.

| Type | Editor |
| --- | --- |
| None | The request is sent without a body. |
| JSON | Code editor with JSON highlighting. Comments (`//` and `/* */`) are allowed: Ctrl+/ comments out the selected lines. Comments are kept in the request and left out of what is sent, copied as cURL, shown in snippets and generated docs. A trailing comma left behind by a commented-out last field is dropped too; a trailing comma in a body without comments is sent as written. |
| Text | Code editor, plain text. |
| XML | Code editor with XML highlighting. |
| SOAP | XML editor with a toolbar. |
| Form URL-encoded | Table of name and value rows. |
| Multipart | Table of rows where each row has a Type of Text or File. Use it to upload files with form fields, as an HTML form does. |
| File | Choose a single file to upload as the whole body. |

Details:

- File attachments, in the File type and in Multipart file rows, work differently in the two apps:
  - The desktop app keeps only the file's path and reads the file from disk while the request is sent, so the file is never loaded into memory or saved in the collection. The file row shows its current size on disk, and hovering it shows the path. The files of one request can be up to 1 GB together. A folder you have not trusted cannot send them, and the CLI does not send them. Files on network shares (`\\server\share\...` or `//server/share/...`) and device paths are refused, so Windows never sends your sign-in to another computer; copy the file to this computer or map the share to a drive letter. AWS Signature, Hawk, EdgeGrid and OAuth 1.0 sign the whole body, so with them the files are limited to 10 MB. A large upload can take longer than the default 30 second timeout; raise it under **Settings**, or turn on **No timeout**.
  - The web app keeps the file's content in the request, and a file is limited to 3 MB, because the hosted proxy accepts requests of at most 4.5 MB. A larger file is refused with a message that says so.
- A Multipart file row can hold a file name with no file behind it, as rows do after an import from Postman, Insomnia or Bruno, or when a request file in a workspace folder names a file without its content. The row shows the name with **(no file chosen)** and a **Choose file** button; choose the file again before you send. Until then **Send** stops with the message `the file field "name" has no file. Choose a file for it, or turn the row off`, in the app, in `gostman send` and `gostman run`, and in the MCP tools, and nothing is sent. A file you did choose that has no bytes still sends, as an empty file. Code snippets and the curl, `.http`, Hurl and HAR exports keep the row as a file, using the placeholder name `file.bin` (snippets) or `body.bin` (exports) when it has none.
- Gostman adds a `Content-Type` for the body type (`application/json`, `text/plain`, `application/xml`, a multipart boundary and so on) only when the request has no `Content-Type` header of its own. For a custom media type such as `application/vnd.acme.event+json`, choose **Text** (or JSON or XML) and add a `Content-Type` header with that value in the Headers tab; the header is sent as you wrote it, and **Code** shows it. A row that is switched off does not count. Do not set `Content-Type` yourself for Form URL-encoded and Multipart bodies, because a multipart body needs the boundary Gostman writes into it.
- Under the File type, **Encode JSON as a binary format** turns JSON you type into MessagePack or CBOR bytes and attaches them as the file (`body.msgpack` or `body.cbor`, with the matching `Content-Type`). The JSON is encoded when you press **Encode and attach**, so `{{variables}}` in it are not replaced at send time.
- Switching between raw types (JSON, Text, XML, SOAP) keeps the same text. Switching between the groups None, Form URL-encoded, Multipart, File and raw types keeps a separate draft for each group, so you can switch back without losing it.
- For JSON and XML, **Format** at the right of the toolbar (or Shift+Alt+F in the editor) indents the body. `{{variables}}` are kept as written, also where JSON expects a value, and numbers, key order and duplicate keys are left exactly as they are. Undo (Ctrl+Z) restores the previous text. When the body is not valid, nothing is changed: a notice names the problem with its line and column, for example "The JSON cannot be formatted at line 3, column 3: Expected ',' or '}' after the property value", the cursor moves to that place, and **Go to line** takes you back to it later. The same message appears when you hover the underlined spot while typing.

  ![A JSON body with a missing comma: the notice reads "The JSON cannot be formatted at line 4, column 3: Expected ',' or '}' after the property value" with a Go to line 4 link](../screenshots/format-error.webp)
- For SOAP, the toolbar offers SOAP 1.1 and SOAP 1.2, a SOAPAction field and a Format XML button. Choosing SOAP with an empty body inserts a SOAP 1.1 template.
- When the method is GRAPHQL, the Body tab shows a notice: the body is built from the GraphQL tab and the Body tab is not sent.

![Multipart body with two text fields, a file field and a disabled row](../screenshots/request-body.webp)

### Auth

The Type list in the Auth tab holds these choices:

- Inherit, which uses the auth of the folder or collection. See [Folder and collection settings](folder-settings.md).
- No auth. A request set to No auth is sent without authentication. New requests start with No auth, or with Inherit when the folder they are created in (or the collection) sets an auth; see [Folder settings](folder-settings.md).
- Basic: Username and Password.
- Bearer token: Token.
- API key: Key, Value and Add to (Header or Query params).
- OAuth 2.0.
- Digest: Username and Password. The request is sent first without credentials and repeated with a Digest answer when the server challenges it.
- NTLM: Username, Password and Domain. The handshake runs when the server asks for it.
- Kerberos (Negotiate): optional Username, Password, Realm, Service principal name (SPN) and Keytab file. Works in the desktop app and the command line only, so the web app leaves it out of the Type list; a request that already uses it keeps it and says so. See [Kerberos (Negotiate)](#kerberos-negotiate).
- AWS Signature V4: Service, plus either Access key ID and Secret access key (with an optional Session token) or a Profile. Region is required unless the profile sets one. See [AWS profiles](#aws-profiles).
- OAuth 1.0: consumer key and secret, access token and token secret, signature method (HMAC-SHA1, HMAC-SHA256, RSA-SHA1, RSA-SHA256 or PLAINTEXT), and optional realm, callback URL, verifier, nonce and timestamp. Send in chooses Authorization header, Query params or Form body.
- Akamai EdgeGrid: Client token, Client secret and Access token are required. Headers to sign, Max body size, Nonce and Timestamp are optional.
- WS-Security: adds a SOAP `wsse:Security` header with a UsernameToken (plain or digest) and an optional Timestamp; see [WS-Security](protocols.md#ws-security).
- JWT Bearer: Gostman signs a token from Payload (JSON) for every request. HS256, HS384 and HS512 use a Secret, plain or Base64; the RS, PS and ES algorithms use a Private key, as PEM (PKCS#8, PKCS#1 or SEC1) or as a JSON Web Key with the private part (`kty` RSA or EC). An EC key needs `x`, `y` and `d`, and `x` and `y` must be the public half of `d`; a key whose public part is missing or does not match is refused with a message. A `kid` in the JWK is added to the token header. Extra header fields such as `kid` are optional. **Expires after** (seconds, or a duration such as `15m`) adds `iat` and `exp` to the payload unless the payload already sets them. Add to puts the token in the Authorization header after Header prefix (default `Bearer`) or in a query parameter (default `token`). A payload that is not a JSON object stops the send with a message.
- ASAP (Atlassian): Issuer, Audience, Key ID and Private key are required; Subject, Additional claims and Expires after (default `1h`) are optional. Each request gets a new token with `iat`, `exp` and `jti`, sent as a Bearer token.
- Hawk: Hawk Auth ID and Hawk Auth Key, with the Algorithm `sha256` or `sha1`. Payload hash set to Include adds a hash of the body. Extra data, App ID and Delegation are optional; Nonce and Timestamp are generated when empty.

A signing method (AWS Signature V4, OAuth 1.0, Akamai EdgeGrid, Hawk) that has some of its required fields filled in and others empty stops the request before it is sent and names the empty fields, so it is never sent unsigned without a word. With every field empty, the request is sent as it is. OAuth 1.0 also stops with the reason when it cannot sign, for example with a private key that is not an RSA key.

JWT Bearer and ASAP also apply to WebSocket and gRPC connections, because they do not depend on the body.

#### Kerberos (Negotiate)

Intranet APIs behind IIS, Apache or nginx often answer `401` with `WWW-Authenticate: Negotiate`. Choose **Kerberos (Negotiate)** and send: Gostman sends the request, and when the server asks for Negotiate it answers with a SPNEGO token ([RFC 4559](https://www.rfc-editor.org/rfc/rfc4559), [RFC 4178](https://www.rfc-editor.org/rfc/rfc4178)) and sends the request again. The exchange has at most 4 rounds, so a server that keeps asking ends the request with an error. If the server sends a final token, Gostman checks it (mutual authentication) and fails the request when it does not check out; a server that sends none is accepted. The identity goes only to the address of the request, never to a redirect on another origin, and only HTTP and HTTPS requests use it.

- **Windows.** With no username, the request uses the account you are signed in with (Windows SSPI), with no password. A username, password and realm replace it; write the username as `name`, `DOMAIN
ame` or `name@realm`, and give the domain in Realm when the name has none.
- **macOS and Linux.** With no username, the request uses the ticket from `kinit`. Gostman reads the credential cache named by `KRB5CCNAME` (`FILE:/path` or a plain path; the default is `/tmp/krb5cc_<uid>`) and the settings in `KRB5_CONFIG`, or `/etc/krb5.conf` when that is not set. Only file caches can be read, not `KCM:`, `KEYRING:` or the macOS `API:` cache, so on a Mac run `kinit -c FILE:/tmp/krb5cc_gostman` and start Gostman with `KRB5CCNAME=FILE:/tmp/krb5cc_gostman`. A username and password get a ticket from the KDC; a username with a **Keytab file** does the same without a password. In the command line a keytab is read only with `--allow-files`, and then only from the workspace folder; the desktop app reads it from the folder you trust.
- **Service principal name.** The SPN is `HTTP/` plus the host of the URL, in lower case, with no trailing dot and no port. Gostman uses the host as you typed it and does not look up its canonical name in DNS, the way browsers can, because whoever controls DNS could then pick the service your ticket is made for. If the server is registered under another name, such as a load balancer's real host, write it in **Service principal name**, for example `HTTP/web01.corp.example.com`. On macOS and Linux the realm of the SPN comes from the `[domain_realm]` section of `krb5.conf`. In an agent session the host of the SPN must be on the allowlist too.
- **When the account has no Kerberos ticket.** Windows then offers NTLM, which would send a hash of your sign-in to whichever server asked. Gostman does not do that for your own account: the request stops with a message. Give a username and password to use NTLM on purpose, or pick the NTLM type.
- **Not available:** the web app and the hosted proxy at gostman.com have no ticket of yours to send, so the request fails with a message that says so; open it in the desktop app or run it with the command line. A folder you have not trusted yet cannot use it either. Delegation of your ticket and channel binding (extended protection) are not supported.

The code snippets of cURL (`--negotiate -u :`) and PowerShell (`-UseDefaultCredentials`) carry it; the other languages have no built-in Negotiate and show the request without it.

![The Auth tab set to JWT Bearer with HS256, a masked secret, a JSON payload that uses {{user_id}} and {{$timestamp}}, a kid header field and the Authorization header placement](../screenshots/auth-jwt.webp)

A password, token or secret that you type into a request that is not saved is not written to the open-tabs record, so it is gone after you reload the page or restart the app. The Auth tab then says that it was not kept; save the request to keep it (a saved request keeps its secrets, and a value you pasted into a saved request but did not save comes back as the saved one).

Password, token and secret fields accept `{{variables}}` like other fields, with the same suggestions and colours. A value made only of placeholders, such as `{{token}}`, stays readable; a value with typed text in it is masked, and the eye button shows it. Auth overrides a header or parameter of the same name.

OAuth 2.0 has these fields:

- Grant type: Client credentials, Password, Authorization code, Implicit or Device code.
- Issuer, with **Discover**: enter the provider's issuer, such as `https://login.example.com/realm`, and Discover reads its `/.well-known/openid-configuration` and fills in the authorization, token and device authorization URLs. The document must name the same issuer, or nothing is filled in. With an issuer set, a sign-in answer that names another issuer is discarded; an issuer written with variables is compared after they are filled in. An issuer written as a variable, such as `{{idp}}`, is kept as you wrote it, and the URLs it fills in start with the variable, such as `{{idp}}/token`, so each environment can point at its own provider.
- Authorization URL and Callback URL, for Authorization code and Implicit.
- Device authorization URL, for Device code only.
- Token URL and Client secret, for every grant except Implicit. Client ID and Scope for all of them.
- Username and Password, for the Password grant only.
- Send credentials in: Basic auth header or Request body, for every grant except Implicit.
- Use PKCE, for Authorization code only.
- Resource: the address of the API the token is for ([RFC 8707](https://www.rfc-editor.org/rfc/rfc8707)). It goes on the authorization request and on every request to the token endpoint.
- Extra parameters: rows of name, value and **Send in** for the values a provider asks for besides the standard ones, such as `audience` on Auth0, Azure AD, Okta or Keycloak. **Add audience** adds a row with that name. See below.
- Header prefix.
- Send the ID token instead of the access token: sends the OpenID Connect ID token the provider returned, for APIs that expect it. The provider returns one when the scope includes `openid`.
- Access token, or ID token when the option above is on.

Each extra parameter row has a name, a value and a place to send it in. The value accepts `{{variables}}` like the other fields, a row can be switched off with its checkbox, and an empty value is sent as an empty value.

| Send in | What it does |
| --- | --- |
| Authorization URL | A query parameter of the sign-in address. For Authorization code and Implicit. A new row starts here for those grants. |
| Token request body | A field of the form body of the request that asks for a token: client credentials, password, the code exchange, the device authorization request and its polling. A new row starts here for the other grants. |
| Token request header | A header on every request to the token endpoint, including renewals. |
| Refresh request body | A field of the form body of the request that renews a token with a refresh token. |

A row for a request the grant never makes is ignored. Each parameter name may appear once in a request (RFC 6749 sections 3.1 and 3.2), so a row whose name Gostman already sends in the same request, such as `state`, `redirect_uri`, `code_challenge`, `client_id` in the body, `grant_type`, or `scope` and `resource` when their own fields are filled in, is refused with a message before anything is sent. Remove the row, or clear the matching field. Two rows with the same name are refused too, except `resource`, which RFC 8707 allows to repeat. A name written as a variable is compared after it is filled in, and a parameter typed into the Authorization URL counts too. A header row cannot replace `Accept`, `Content-Type` or the `Authorization` header that carries the client credentials, and a header name or value with a line break or other control character is refused. Two requests that differ in an extra parameter keep separate tokens, so two requests with different audiences never share one.

A row whose name looks like a credential, such as `client_secret` or `api_key`, is treated like a secret header: the secret scan flags a typed value, exports and shares replace or warn about it, and agents never see it. Put it in a secret variable and use `{{name}}`.

Get token requests a token and Clear token removes it. The panel shows whether a token exists and when it expires. For Authorization code and Implicit, the panel waits for you to finish signing in in your browser, and Cancel stops the wait. In the web version the sign-in opens in a pop-up; if you close it before you finish, choose Cancel. For Device code, the panel shows a code and a link to the provider's sign-in page; open it on any device, enter the code, and the token arrives when you finish. Cancel stops the wait. For the callback address to register with your provider, see [Scripts and checks](scripting-and-settings.md#oauth-20-callback).

The Implicit grant (`response_type=token`) takes the access token straight from the sign-in answer, so it has no token URL, client secret, PKCE or refresh token. Gostman checks that the answer carries the `state` it sent, keeps the token until the `expires_in` the provider reported (no expiry is shown when it reports none), and asks you to choose Get token again after that. The provider returns the token in the part of the address after `#`, which a browser never sends to a server: the desktop app opens its sign-in page in your browser, and a small page on `localhost` reads that part and hands it to the app; the web version reads it in the pop-up. Register the same Callback URL as for Authorization code. OAuth 2.1 drops this grant, so use Authorization code with PKCE when the provider offers it.

A token belongs to the environment that was active when it was fetched or typed in. After you switch to another environment, it is not sent: the panel says so, a client credentials or password token is fetched again for the new environment, and the other grants ask you to choose Get token. The default environment keeps the same identity when you reload or restart, so its tokens stay. A token saved by an earlier version, which gave the unsaved default environment a new identity at every start, needs one more sign-in.

A token is renewed before it is sent when it has expired, using the refresh token when there is one. When a server still answers `401` to a token that looked valid (revoked early, or a provider that reports no expiry), Gostman asks for a new token once and sends the request again, in the app, in the Runner and in `gostman run`. Requests that change data (`POST`, `PATCH`, GraphQL) are sent again only when the `401` carries a `WWW-Authenticate` header, which is how a server says it refused the request for its credentials; `GET`, `HEAD`, `OPTIONS`, `QUERY`, `PUT` and `DELETE` are sent again either way. A second `401` is shown as it is, and requests that run together share one renewal, so a refresh token that works only once is not used twice. When the provider refuses to renew, the response says the sign-in has ended and the **Open Auth** button goes to the place where Get token is.

### AWS profiles

AWS Signature V4 can read its keys from your AWS files instead of the request. Type a profile name in **Profile** (it accepts `{{variables}}`, so each environment can use its own) and Gostman reads it the way the AWS CLI does, from `~/.aws/credentials` and `~/.aws/config`, or the files named by `AWS_SHARED_CREDENTIALS_FILE` and `AWS_CONFIG_FILE`. The profile can hold:

- Static keys, `aws_access_key_id`, `aws_secret_access_key` and `aws_session_token`. A key in the credentials file wins over the same key in the config file.
- An SSO login, either `sso_session` with an `[sso-session]` section or the older `sso_start_url` settings. Gostman uses the token that `aws sso login --profile NAME` saved under `~/.aws/sso/cache` and asks the SSO portal for the role's keys. When the token is missing or has expired, the send stops with a message that tells you to run that command. Gostman never renews the login itself.
- A `credential_process` command, which prints the keys as JSON. It runs only where commands are allowed: in the desktop app for a trusted folder, and in the CLI with `--allow-aws-profiles`. A command that prints an `Expiration` is not run again until then.

Keys typed in the request win over the profile, and an empty Region takes the profile's `region`. Keys from a profile are kept in memory until one minute before they expire, are never saved in the collection, history or exports, and are hidden from agents and AI prompts like any other credential. A profile that uses `role_arn` to assume a role is not supported and says so.

Profiles work in the desktop app, in `gostman run`, `flow`, `send` and `load` with `--allow-aws-profiles`, and not on the web, in agent sessions or in folders you have not trusted, because those cannot read your AWS files. There the send stops with a message instead of going out unsigned.

### Vars

The Vars tab holds variables that apply to this request only. See [Variables](variables.md) for scopes and precedence, and [Typed request variables](variables.md#typed-request-variables) for the Type column. Each row has a checkbox, a name, a type, a value, a **Field options** button and a remove button. Bulk edit keeps the type and field options of rows whose names stay the same.

![The Vars tab with typed variables and the inherited list switched on](../screenshots/variables-inherited.png)

By default the tab lists only this request's variables. Turn on **Show inherited variables** under the table to list the variables the request picks up from the global, collection, environment, folder and session scopes, with the scope each comes from. Secret values are shown hidden, and a variable with the same name here is left out because it wins. The choice is remembered for every request.

### Variables view

The switch at the right of the request name, **Full editor** and **Variables**, changes how a request is shown. The Variables view keeps the request name, the variable fields, Send and the response, and hides the address, the other tabs, Save and Code. It is meant for requests that other people only have to fill in, often together with a pre-request script that builds the real request from the values.

![A request opened in the Variables view with a response below](../screenshots/variables-view.png)

- Each variable that is switched on in the Vars tab is a field. Open **Field options** on a row to set a label, help text shown under the field, a placeholder, whether a value is required, and whether the variable appears in the Variables view. Choices for the **One of a list** type are written separated by commas. A mark before **Field options** shows which rows appear as fields.
- The checkbox at the start of a row switches the variable on or off. A variable that is off is not sent, not checked and not shown, so its field options have no effect. Unticking **Show in the Variables view** only hides the field: the value in the Vars tab is still sent and still checked. A hidden variable that needs a value it does not have, such as an empty required one or one whose value is a reference without a value, is shown anyway until the Vars tab gives it one, so the person filling in the form can always send. A hidden variable that a session value already supplies stays hidden, unless that value does not fit the type: then the field appears showing the session value, with the message. A hidden variable whose value comes from a field, such as `q` set to `{{city}}`, stays hidden: it is judged by the value the form would send, so it needs nothing of its own while the City field gives it a value, and it is shown only when no field feeds it.
- A typed variable gets a matching control: a checkbox for **True or false**, a drop-down for **One of a list** and a taller box for **JSON**. **Number** and **Whole number** are text boxes that keep exactly what you type, `{{references}}` included, and say under the field when it is not a number. A value that does not fit the control, such as `abc` after switching a row to True or false or a value with spaces around it, stays visible in a text box with its message.
- What you type is what is sent. The fields start with the values saved in the Vars tab, and what you type is kept with the tab, not with the request: the request is not marked as changed, Save does not write it, and in a folder workspace nothing changes in Git. **Reset values** goes back to the saved values. A value the author changes in the Vars tab replaces what was typed for it for good: if the author changes it back later, the field shows the author's value, not the old typing. To change the values a request starts with, edit them in the Vars tab of the full editor and save.
- When you send from the Variables view, each field is the value of its variable for that send and wins over every other variable with the same name, session values included, like `--var` in the CLI. An empty field is sent empty: a session value with that name is never used in its place, so the same form always sends the same thing. Variables that are not fields, such as hidden ones, still use a session value when there is one. A pre-request script can change a value on purpose: `env.session.set('city', env.get('city').toUpperCase())` sends `PARIS` when you type `Paris`, and the next send starts again from the field. The full editor, the runner and the CLI use the Vars tab with the usual [precedence](variables.md#scopes-and-precedence).
- Send, Ctrl+Enter (Cmd+Enter on macOS) and Enter in a field all check the fields first (Enter in a JSON field adds a line). A required field that is empty or a value that does not match its type is marked, the first one gets focus, and nothing is sent. When the problem is a hidden variable that takes its value from a field, the message is shown under that field in the words of the form, without the hidden name: with `q` set to `{{city}}` and marked Required, an empty City says "City needs a value.", and a hidden Number fed by an Amount field holding `abc` makes Amount say "Amount must be a number." When several fields feed the variable, each says so with all of their names: "First or Last needs a value." A field the form cannot be sent without because a hidden required variable depends on it, such as City here, shows **Required** like a field that is required itself; with First and Last, either one is enough, so neither shows it. The check is made on the value that would be sent, wherever it comes from: a required field whose value is a reference such as `{{token}}` counts as empty when `token` has no value or is not defined anywhere, a typed value that refers to another variable or to a [dynamic variable](variables.md#typed-request-variables) is checked after it is filled in, and a session value that replaces a typed variable has to fit the type too. The same check runs when a request is sent from the full editor, the runner or the CLI, where the response reads "The request was not sent because of its variables".
- The choice of view is kept per tab. **Opens in** under Settings sets the view a request opens in, so the author of a request can make it open in the Variables view; choosing it does not switch the tab you are working in. It is saved with the request. A WebSocket, Socket.IO or MQTT request has no Variables view.

### Extract

Extract rules copy a value from each response into a variable, so later requests can use it as `{{variable_name}}`. The **Keep in** column chooses where: a session value that is never written to disk, or the active environment. See [Variables](variables.md#setting-variables-from-a-response) for the default in each kind of collection. Each row has:

- A checkbox that turns the rule on or off.
- Variable: the name to save. Any name you can write between `{{` and `}}` works, dots included, such as `auth.token`; it cannot contain `}` or start or end with a space.
- From: JSON body, Header, Cookie or Status code.
- Path or name: a JSONPath such as `$.data.token` for JSON body, a header name, or a cookie name. It is disabled for Status code.
- Value in last response: a preview of what the rule finds in the current response.

Rules run after every response. Run now applies them to the last response, and a line below the table lists the variables that were saved. The same rules are described in [Variables](variables.md#setting-variables-from-a-response).

### Checks

The Checks tab has three views: Assertions, Pre-request script and Post-response script. The response panel shows the results in its Checks tab, whose count turns red when a check fails and green when all pass. For the script API and sandbox, see [Scripts and checks](scripting-and-settings.md).

Each assertion row has a checkbox that turns it on or off, an Expression, a Check and an Expected value. Expressions start at the response, `res`: `res.status`, `res.headers.name`, `res.body.path` or `res.responseTime`. An expression that does not, such as `status` or `$.data.id`, fails with a message that gives the fix (`Write res.status`, `Write res.body.data.id`), in the app and in `gostman run` alike. Checks share the collection's script time limit; when they run past it, the result names the checks rather than a script. A matches regex check whose pattern runs for more than 1 second fails with a message that the regular expression was too slow, rather than as a mismatch; in the app a pattern that never finishes stops the checks at the time limit. The expected value can use `{{variables}}`, including values extracted from an earlier response and columns of a data file; a name that is not defined is compared as written. The Check list includes:

- Comparisons: equals, does not equal, is greater than, is at least, is less than, is at most.
- Text and list checks: contains, does not contain, starts with, ends with, matches regex, is one of, has length.
- Checks without an expected value: is defined, is undefined, is null, is empty, is not empty, is true, is false, is a number, is a string, is a boolean, is an array, is an object.
- matches schema: the expected value is a JSON Schema, such as `{"type": "object", "required": ["id"]}`, or a `{{variable}}` that holds one. The button next to the field opens the schema in an editor. A failure lists each place that does not match and why, for example `$.items[2].price should be a number, but it is the text "12.5".` See [JSON Schema checks](scripting-and-settings.md#json-schema-checks).
- matches snapshot: the expected value is a stored copy of a response value, written as a JSON object: `{"expected": {...}, "ignore": ["$.id", "$.items[*].createdAt"], "ignoreOrder": false}`. The check fails when the value at the expression (usually `res.body` or `res.headers`) differs from `expected`, and lists each difference with its path, for example `$.items[1].price: expected 3, got 4`, `$.name: expected "Kettle", but it is missing` or `$.extra: not in the snapshot, got true`. `ignore` is a list of JSONPaths that are left out of the comparison on both sides, and `ignoreOrder: true` compares arrays without regard to the order of their items. The snapshot is part of the request, so in a folder workspace it is saved in the request's YAML file and goes through Git like the rest. Next to the field, **Edit snapshot** opens the JSON and **Update snapshot from the last response** replaces `expected` with the response you have, keeping your `ignore` and `ignoreOrder` settings. Fields whose names look like credentials are not stored; they are replaced by `(ignored)` and their paths added to `ignore`. **Add checks from this response** also offers a snapshot of the request's default saved example when its body is JSON, so a stored example can serve as the baseline. Writing or refreshing a snapshot also replaces with `(ignored)` the value at every ignored path, everything under a field whose name contains a credential word from the list of sensitive names used by redaction (token, password, secret, key, auth, cookie, session and so on, including objects and arrays), strings that look like tokens, JWTs, bearer values or API keys, ISO dates and UUIDs; later runs treat those paths as ignored, so they still pass. Snapshots are plain text that goes into Git: review the diff before you commit it.

**Add checks from this response**, in the response toolbar and at the top of the Assertions view once an HTTP response has arrived, builds assertions from the response you just received: the status code, the content type, a JSON Schema of the body, and a response time budget. A dialog lists them with checkboxes, and the **Add checks** button (for example **Add 3 checks**) appends the checked ones to the request's assertions. Checks the request already has are not offered again. The schema records each field's type and which fields were present; extra fields are allowed, numbers are not required to be whole, a field seen as both null and a value accepts both, and a field that was only ever null accepts any value. The response time budget is twice the time the response took, rounded up to 100 ms and at least 200 ms, and starts unchecked.

![Assertions and check results](../gostman-gui/frontend/src/assets/landing/tests.webp)

### Settings

| Setting | Meaning |
| --- | --- |
| Timeout (ms) | Empty uses the **Default timeout** from Preferences, which is 30 seconds unless you change it. A number too large to use is lowered to the largest the field takes, 9007199254740991, which in practice never ends. |
| No timeout | The request waits until the server answers, however long that takes, for a debugging session where the server stops at a breakpoint. Cancel stops it. It beats the **Default timeout**, and a timeout typed in the field turns it off. In the web app with the hosted relay the box is not shown, because the relay ends every request after 30 seconds (a request that already has it on keeps the box, so you can turn it off). A local relay or the desktop app has no such limit. A pre-request script can turn it on for one send with `req.setTimeout(-1)`. A request sent from a script (`sendRequest`) still stops after 5 seconds, and so does a request in a [monitor](runner-load-and-scan.md#monitors) after the **Default timeout**. |
| Follow redirects | On by default. A request made from a pasted or imported curl command has it on only when the command has `-L`, `--location`, `--location-trusted` or `--follow`, as in curl. Copy as cURL and the curl export write `-L` when it is on. |
| HTTP version | Automatic by default: HTTP/2 when an HTTPS server offers it, HTTP/1.1 otherwise. **HTTP/1.1** never uses HTTP/2. **HTTP/2** sends HTTP/2 only: an HTTPS server that does not offer it fails the request, and a plain `http://` URL uses HTTP/2 with prior knowledge (cURL's `--http2-prior-knowledge`). The Timeline shows the protocol that was used. |
| Verify TLS certificates | On by default. Clear it to accept certificates that fail verification. |
| Network | **Inherit** by default. Choose a preset (Fast 3G, Slow 3G, High latency, Flaky, Offline), **Custom** latency, download and upload speed and drop rate, or **No simulation**. See [Simulating a slow or flaky network](secrets-and-network.md#simulating-a-slow-or-flaky-network). |
| Send cookies from the cookie jar | On by default. Clear it to send the request without stored cookies. |
| Store cookies the response sets | On by default. Clear it to leave the cookie jar unchanged. |
| Stream as server-sent events | Streams the response as events. Adds Reconnect when the server closes the stream, Max events (default 10000) and Max seconds (default 300). |
| Tags | Labels such as `smoke` or `regression`. Type a tag and press Enter or a comma; Backspace in the empty field removes the last one. Tags already used in the collection are suggested. Case is ignored, so `Smoke` and `smoke` are one tag. The runner dialog and `gostman run --tags` use them to run a subset. |
| Opens in | **Full editor** by default. **Variables view** opens the request showing only its variables, Send and the response. See [Variables view](#variables-view). |
| Expand JSON responses | How many levels of a JSON response are open when it arrives: **App default** (level 2, or level 3 for MCP and GraphQL, one more for each single-key wrapper; the list shows the starting level), Level 1 to Level 4, or All levels. See [Expanding the JSON tree](#expanding-the-json-tree). |
| Description | Markdown shown in generated documentation. |

The tab shows only the settings that apply to the request: gRPC and remote MCP requests have Timeout (ms), Verify TLS certificates and Network, a local `stdio:` MCP server has Timeout (ms), and WebSocket requests have only Tags and Description. A setting you changed stays visible even when it does not apply.

A dot on the Settings tab means one of the connection settings differs from its default: a timeout is set, redirects, TLS verification or one of the cookie options is turned off, streaming is on, the request sets its own network conditions, or it sets its own proxy. Opens in, Expand JSON responses, Tags and Description do not light it.

### Notes

The **Notes** tab keeps a thread of comments on the request: who wrote each one, when, and whether it is resolved. **Resolve** greys a note out and **Reopen** brings it back; the tab badge counts the open ones. Notes are saved in the request's file under `notes:`, so a teammate sees them in the Git diff and reviews them like any other change. Set the name shown on your notes under **Preferences**, **Requests**, **Your name on notes**; without one they show as Unknown. Folders and collections have the same tab in their settings.

Notes are plain text shared with everyone who has the workspace. Do not paste secrets: the box warns when the text looks like a credential, but the check is a hint, not a guarantee. Notes are kept in a Gostman export and are not written to OpenAPI, Postman, Bruno, Insomnia or other exports.

## Variables in inputs

URL, header, parameter and body fields recognise `{{name}}`. Defined names are underlined, and hovering one shows its value and where it comes from. Typing `{{` opens a list of names; use the arrow keys with Enter or Tab to pick one, and Escape to close the list. Ctrl+Space opens the same list without typing `{{`: the word before the caret filters it, and the name you pick is written with its braces. With nothing before the caret, it lists your variables first and then the dynamic ones.

![Ctrl+Space after typing "us" in a JSON body lists userEmail, userId and userToken with their values, the token masked](../screenshots/variable-suggestions.webp) Secret values are masked in these hints.

When a sent request used a name that nothing defines, the response panel says so and lists the names. Select a name, or **Open Environments**, to open the Environments dialog with a new row for that name in the active environment, ready for its value.

A name written as `{{?name}}` is asked for when you send the request. A dialog titled "Values needed" lists each name with a field. Send continues with the values you entered and Cancel stops the send. See [Variables](variables.md#prompt-variables) for scopes, dynamic variables and secrets.

## The response viewer

The response panel sits below the request. Drag its top edge to resize it and double-click the edge to reset the height; the height you choose is kept for the next time you open the app. The chevron button collapses it, and the fullscreen button expands it.

![A PNG image response shown in the Body tab of the response panel](../screenshots/response-image.webp)

Before the first send the panel reads "No response yet". While a request runs it shows placeholder lines until the server answers.

### A response that arrives slowly or stops halfway

As soon as the server sends its status and headers, the panel shows them with the part of the body that has arrived, and a line above the body says how much has come in so far. Text keeps appearing as it arrives, so an event stream, a stream of JSON lines or a slow download can be read while it runs. **Cancel** stops the request and keeps everything that arrived: the status, the headers, the cookies and the text so far. Only the first 1 MB of text is shown while the response is still arriving; the full body replaces it when the response ends.

When the body does not arrive in full, because the server closed the connection, the request timed out or you pressed Cancel, the response keeps the status, the headers, the cookies and the bytes received, and says what happened, for example "The server answered 502, then the connection closed after 28 of 1000 bytes." The panel marks it **Incomplete** and offers **Try again**. Only a request whose server never sent a status line shows an error title such as **Request timed out**. A request you cancel before anything arrives shows a plain **Request cancelled** with **Try again**, not an error.

An incomplete response counts as a failed request, whatever its status: a run, a flow, a monitor, `gostman send` (exit code 1) and the MCP `send_request` tool report it as failed, with the same sentence. Checks still run on what arrived, so a check can read the status, the headers or the part of the body that came in. Extract rules and post-response scripts do not run, because values read from a cut body can be wrong. For the same reason, a script that calls `sendRequest` gets an error instead of a cut answer. An incomplete response cannot be saved as an example, and the history of the request lists it as cut off.

### Summary and toolbar

The toolbar shows the status and, for a completed request, the duration in milliseconds and the size. Hover the timing for a breakdown. A request that got no response shows an error title instead: Invalid request, Script failed, Network error, Request timed out, Request cancelled, Address blocked or Folder not trusted. The Body tab then shows the message with an **Explain with AI** button when [AI](ai.md) is turned on; for Folder not trusted it offers **Trust this folder** instead.

The toolbar buttons are:

- Earlier responses, with their count, once the request has an earlier or kept response
- Search body (Ctrl+F)
- Copy body
- Download body
- Explain with AI, for a response with a failed status, when AI is turned on
- Save as example
- Add checks from this response, for an HTTP response
- Fullscreen

Responses are limited to 50 MB in the desktop app, the CLI and the [local relay](cli.md#local-relay-for-the-web-app), and to 3 MB in the web app through the hosted proxy. A longer response is cut off at the limit, and the panel says so; the body shown, copied and saved is then only the first part.

### Earlier responses and comparing

Gostman keeps the responses of each request in its [history](#history), so they are still there after a restart: the status, headers, cookies, body and timing of the last 10 sends of each request by default, with the request as it was sent. A request opened with no response of its own shows its latest kept response, and selecting a call in History or **Show response** in the Calls tab shows that call's response. The desktop app keeps them in its data folder, never in a workspace folder, and the web app in the browser's storage. In **Preferences > Requests**, turn **Keep responses in history** off, change **Responses kept per request** (1 to 100), or change **Largest body kept** (1 to 50 MB; a larger response keeps its status, headers and timing without the body). Older responses are deleted while their calls stay in History, and so are the oldest ones once all kept responses together pass 128 MB, a deleted History entry takes its responses with it, and **Clear history** deletes them all. With **Keep responses in history** off, nothing new is kept, including from the CLI and agents.

1. Select **Earlier responses** in the toolbar and pick one. The list shows the time (with the date for an earlier day), the host and the start of the query string of the address that send used, the status, the duration, the size and, for a response sent by the CLI or an agent, its source. The host and query are what tell two sends of the same request apart when only a parameter or the environment changed.
2. The panel shows that response with its headers, cookies and timeline, under the notice "Showing the response from" and its time. Download body, Save as example and Add checks from this response are hidden while it is shown. The request editor above switches to the request from that send: its method, address, parameters, headers, body, authentication and variables, as you wrote them, so `{{server}}` stays `{{server}}`. The **Request** tab shows the same request with every variable resolved. The name, scripts, checks and saved position of the tab stay as they are. Your own edits are set aside, not lost: going back to the latest response puts them back, and the tab is not marked unsaved just because you are looking at an earlier send. **Open the request as it was sent** opens a copy of that request in a new tab instead.
3. Select **Compare with the latest** to open the two side by side. The same action is **Compare with the previous response** in the **Earlier responses** list (and in the command palette) when the newest response is shown, so two responses are one click apart, and it still works after a restart because it reads the kept responses. **Body** compares the bodies, with JSON formatted first so that only real changes stand out; **Headers** compares the headers sorted by name; **Request sent** compares the two requests: address, environment, authentication, parameters, headers and body.
4. Select **Back to the latest**, or **Latest response** in the list, to return to the newest response and your own edits. If you edit the earlier request first, your edits stay in the editor. To keep working from the earlier request, edit it, send it or save it: sending or saving makes it the request in the editor.
5. **Delete this response** removes the response shown; **Clear this request's history** removes the request from History with its calls and responses, and can be undone from the notice.
6. **Export as HAR**, at the end of the same list, saves the responses of this tab as a HAR 1.2 file. Each entry holds the request that was sent: its method, the address with its query string, the headers, and the body (`postData`, with the fields and file names of a multipart body, never the file contents). `Authorization`, `Cookie`, `Proxy-Authorization` and `Set-Cookie` values, the values of other headers named like a secret, such as `X-Api-Key`, and secret values show as `***`; `Idempotency-Key` and `Access-Control-Allow-Credentials` are shown as sent. Responses that failed without an answer are left out.

#### Responses from the CLI and agents

`gostman run`, `flow` and `send` with `--keep-responses`, and `gostman mcp` (unless started with `--keep-responses=false`), hand every response to the desktop app on the same machine. The app adds them to History within a few seconds, with their source: the command, such as `gostman send`, or the MCP session name (`--session`, else `agent-` and four characters). So you can open what a coding agent sent, and what it got back, from the request it ran. They are written to the app's data folder and never to the workspace, so the agent cannot read the bodies from the files it works on. History keeps your own requests first: when it is full, requests only the CLI or an agent sent leave before yours.

![The response panel showing an earlier response under the notice Showing the response from, with Compare with the latest and Back to the latest](../screenshots/response-history.webp)

![The Compare responses dialog: the earlier body on the left, the latest on the right, with the changed Authorization token highlighted](../screenshots/response-compare.webp)

### Tabs

| Tab | Shown when | Content |
| --- | --- | --- |
| Body | Always | The response body. |
| Headers | The request completed | Name and Value table, with a count. |
| Cookies | The request completed | Name, Value, Domain, Path, Expires, Secure and HttpOnly. |
| Request | The response came from a request Gostman recorded, or, for an older kept response, the request is still known | The request as it was sent: method and full address with variables filled in, the environment that was active, authentication, query parameters, all headers including inherited and authentication headers, and the body (JSON, XML or text, form fields, or the parts of a multipart body with their file names and sizes). Values of secret variables, tokens and `Authorization`, `Cookie` and similar headers are hidden. **Copy** and **Save to file** are in the body toolbar of the latest response. Bodies over 64 KB are cut off in the view, and bodies over 1 MB cannot be saved here; binary bodies are not shown as text and file contents are never kept. A response kept by an earlier version did not record this, so the tab shows the request as it was written, with variables not filled in, and says so. |
| Timeline | The response has timing data, or scripts ran | See [Timeline](#timeline). |
| Checks | There are check results or a script error | Each result with a pass or fail mark. The count shows passed over total. |
| Console | The request completed | Output of `console.log()` in scripts. |
| Visualize | A script called `visualize()` | See [Visualize](#visualize). |
| Calls | A response is shown, or the request has calls | The summary, chart, filters and list of every send of the request, with a count. Always the last tab. See [Calls](#calls). |

### Hints under the tabs

A note with a button appears above the body when the answer points to its likely cause. It is shown only for these answers:

- **401.** The server refused the request for lack of valid credentials. The note quotes the `WWW-Authenticate` header when there is one, and **Open Auth** goes to the Auth tab, or to the Auth settings of the folder the request inherits from. When an OAuth 2.0 token had just been renewed, it says the server refused the new token too.
- **415.** The server does not accept the content type the request sent. The note names the `Content-Type` that was sent (or says there was none), adds what the server accepts when it names that in `Accept-Post`, `Accept-Patch` or `Accept`, and **Open Body** goes to the Body tab.
- **A redirect to a sign-in page.** The request was redirected to an address such as `/login` or `/signin`, or to a page with a password field, and the answer is that page. **Open Auth** goes to the Auth tab and **Show redirects** to the Timeline tab. A request that itself asks for a sign-in address gets no note.

### Body views

The Body tab chooses a view from the response body and its `Content-Type`.

| Response | Views |
| --- | --- |
| JSON | Pretty, Raw and Hex, plus Table when the body holds a list of objects |
| JSON Lines | The same views as JSON, with the lines shown as a list. See [JSON Lines](#json-lines) |
| XML | Pretty (indented), Raw and Hex |
| HTML | Raw, Preview and Hex |
| Other text | Raw and Hex |
| Image, PDF, audio, video | Preview, plus Raw when the content is text such as SVG, and Hex |
| Binary | Summary (the type and size, and **Save to file**), Hex, MessagePack and CBOR. A `Content-Type` that names MessagePack or CBOR opens that view first. |
| No body | "Empty response body" with the status. |

- A body that is a valid JSON object or array is shown as JSON, with the JSONPath filter, whatever the `Content-Type` says: servers often label JSON as `text/html`, `text/plain` or `application/octet-stream`, or send no type at all. A byte order mark or blank lines before the JSON do not matter, and that holds in scripts (`pm.response.json()` too) and in the response text sent to an AI provider. A bare value such as `123`, `"abc"` or `true`, a page that only contains JSON-looking text, and a body above 500,000 characters keep what the `Content-Type` says (a large body labelled as JSON still offers **Format anyway**), and an image, PDF, audio or video type and a binary body are never shown as JSON.
- A text response in another character set, such as Shift_JIS, windows-1252 or GBK, is shown as text when its `Content-Type` names the set (`charset=`) and the set is one Gostman knows. A body that is not text in that set, a set Gostman does not know and a response without a `charset` stay binary.
- In a window shorter than 700 px the JSONPath filter row is folded away to leave the body more room. A **Filter with JSONPath** button in the response toolbar shows it, and it stays visible while a filter is set. The splitter between the request and the response can be dragged until the request holds about 7.5 rem, and a response panel you have not resized takes at least about 18 rem when the window is short. In a window shorter than 560 px that is wide enough, the two panes sit side by side, as with **Preferences > Response panel > Right**.
- **View as** next to the Body view switch overrides the detected type with JSON, XML, HTML or Text for the response on screen, for example to read a mislabelled XML body as XML or to see a JSON body as plain text. If the body cannot be read as the chosen type, a notice says so and the body stays plain text. The choice applies to that response only; the next response is detected again. It is not offered for binary bodies, images, PDFs, audio, video or an empty body.
- Hex lists the body as offset, sixteen bytes in hexadecimal and the same bytes as text, with `.` for bytes that are not printable. Only the rows on screen are drawn, so a body of many megabytes scrolls smoothly.
- MessagePack and CBOR decode the bytes to JSON text, which you can search and copy like Raw. Binary strings show as `{"$binary": "<base64>"}`, MessagePack extension values as `{"$extension": type, "data": "<base64>"}`, CBOR tags other than dates and big numbers as `{"$tag": n, "value": ...}`, and integers beyond 2^53 as strings. Decoding runs in a background worker and is stopped after 5 seconds. A body over 16 MB is not decoded, nesting deeper than 64 levels and lengths larger than the data are refused, and a `Content-Type` that names MessagePack or CBOR opens the decoded view first only for bodies up to 256 KB; for larger ones, choose the view yourself. A body that is not valid shows the reason.
- Pretty shows a collapsible tree. The first two levels are expanded (three for MCP and GraphQL, and one more for each object around the content that has a single key, up to four), unless the request sets another depth. Very large trees are trimmed, and a notice tells you how many values are hidden. See [Expanding the JSON tree](#expanding-the-json-tree).
- Table shows a list of objects as rows and columns. See [Table view](#table-view).
- The HTML preview runs in a sandboxed frame without scripts, forms or navigation. Images, styles and fonts from other addresses are blocked, so a page cannot reveal your IP address or make the desktop app reach devices on your network; images and fonts written into the page as `data:` addresses still show. **Load remote images** in the notice above the preview loads images from `https` addresses for that response only (styles, fonts, audio and video from other addresses stay blocked), and **Block again** switches them off. An image written with a relative address, such as `logo.png` or `../img/a.png`, in an `img` tag, a `srcset`, a CSS `url()` or a `background` is loaded from the address the response came from, or from the `<base href>` in the page when it has one. Nothing is requested until you choose **Load remote images**. The next response starts blocked again.
- A body over 500,000 characters is shown whole as plain text, without the tree or colours, so the window stays responsive. Only the lines on screen are drawn, and long lines are wrapped to the width of the panel. For JSON, **Format anyway** in the notice above the body pretty-prints it in the background and then offers Pretty and Raw; the rest of the app keeps working while it formats. Table is offered for a large JSON list too, as soon as the background reading finds it.

### JSON Lines

A body with one JSON value on each line (NDJSON, JSON Lines, `application/json-seq`) is shown as a list, so Pretty, Table, the JSONPath filter and **Format anyway** work on it. Pretty shows the lines as the items of one list, and Raw shows the body as received.

- The type is taken from the `Content-Type`: `application/x-ndjson`, `application/ndjson`, `application/jsonl`, `application/x-jsonl`, `application/jsonlines`, `application/x-jsonlines`, `application/json-seq`, `application/stream+json`, or a type that ends in one of these after a plus sign. A body with a single line of that type is a list of one.
- For any other type, such as `text/plain`, a body counts as JSON Lines only when it has at least two lines, every line except the last one is a JSON object, and the last one starts like an object. Ordinary text is left alone, and so is a body that is one JSON document.
- Empty lines are ignored, and `\r\n` line ends work. A line that is not valid JSON, for example one cut off at the end, is left out of Pretty and Table, and a notice names the first such line. Raw still shows every line. If most lines are not valid JSON, the body is shown as text.
- The JSONPath filter works on the list, for example `$[?(@.level=='error')]` keeps the lines whose `level` is `error`.
- Scripts and checks still read the body of a JSON Lines response as text.

### Table view

A JSON body that holds a list of objects, at the top level or inside a wrapper such as `{"data": [...]}`, has a **Table** option in the Body view switch, between Pretty and Raw. It is not offered for any other body: an empty list, a list of numbers, text or lists, or a body that is not valid JSON. The choice is kept like the other views, for the response on screen; the next response is shown in its first view again.

- Each object is a row. The columns are every key found in any object, in the order they are first written in the body, so objects with different keys line up. A key that is repeated inside one object keeps its last value, as in a JSON parser, and keys that differ only by case, such as `id` and `ID`, are separate columns. At most 100 columns are shown, fewer when the list has so many rows that rows times columns would pass 3,000,000 cells, and a notice names how many of how many columns are shown.
- A body with several lists, for example `{"users": [...], "teams": [...]}`, shows the list nearest the top, and the biggest of those when two are as near, and a list above the table switches to another. Only lists at most six levels down are found, and at most 50 are offered. A list inside a row is a cell, not a list of its own. When the list also holds items that are not objects, such as numbers or text, a notice says how many are not shown.
- A missing key shows a dash and is read as "missing", `null` shows as `null` in the colour of the Pretty view, and an empty text shows as `""`. The text `"null"` is shown as text, so the four are different on screen and for a screen reader.
- Numbers are shown as the server wrote them, so `1.0` stays `1.0` and an integer beyond 2^53 keeps every digit; they sort by their value, big integers exactly. A nested object or list shows as one line of compact JSON. A long text, or a nested value, opens in full in a window when you click it or press Enter on it, with a button to copy it. Text from the server is always shown as text, never as HTML.
- Click a column heading, or press Enter on it, to sort: first ascending, then descending, then back to the order of the body. Numbers sort by value, text in natural order (`item2` before `item10`), and values of different kinds one kind after the other. Empty cells, `null` and missing, are always last, in both directions.
- **Filter rows** keeps the rows that have the typed text in any shown cell, ignoring case, and also looks inside nested values. The count beside it reads "12 of 500 rows". Escape clears the filter. The JSONPath filter of the Pretty view is hidden here and does not apply to the table.
- **Copy rows for a spreadsheet** copies the rows you see, in the order you see them, with the columns you see and a first line of column names. The text is tab-separated, so it lands in rows and columns when you paste it. Line breaks and tabs inside a value become spaces, and text that starts with `=`, `+`, `-` or `@` gets a leading `'` so a spreadsheet does not run it as a formula. Numbers are copied as the server wrote them.
- A body over 500,000 characters is read, sorted, filtered and prepared for copying in a background worker, so the window stays responsive while a list of tens of thousands of rows is prepared. Only the rows on screen are drawn.
- With the keyboard, the table is one Tab stop. Arrow keys move between cells, Home and End go to the first and last column of the row, Ctrl+Home and Ctrl+End to the first heading and the last cell, and Page Up and Page Down by a screenful. Enter or Space sorts on a heading and opens a long or nested value. Escape closes the window and puts the focus back on the cell. Screen readers read a grid with its row and column counts and the sort direction of the sorted column. The grid keeps its left-to-right direction in right-to-left layouts, like the JSON tree, and the controls above it follow the layout.

### Expanding the JSON tree

While the Pretty view shows a tree, the row of the Body view switch has three controls on the right:

- **Expand all** opens every level. It is off when the tree already shows everything, that is, no object or list is nested deeper than the current level and you have not closed any node by hand. When the only thing it has to open is nodes you closed by hand, it reopens them and the tree stays at its level. Once the tree shows more than its level, because you expanded all or opened a node by hand, the same button reads **Collapse to level 3** (with your level) and takes the tree back to that level. After **Expand all** it returns to the level you were on before, which is the request's own depth unless you picked another one. A request that itself opens at All levels, with no earlier level to go back to, collapses to the app default for that response. At All levels the button is off when nothing is nested deeper than the level it would collapse to, just as it is at that level.
- The depth list opens the tree to Level 1, 2, 3 or 4, or to All levels. Level 1 shows the top-level keys only. Picking a level, including the one already selected, closes any nodes you opened or closed by hand and shows the tree at that level.
- **Open this request at this depth every time** saves the chosen depth with the request. It is the same setting as **Expand JSON responses** under Settings. The button is off whenever the tree shows the level the request already opens at, including **App default**, so it never turns App default into an explicit level that changes nothing you can see.

![The response toolbar with the expand button, the depth list and the remember button](../screenshots/json-tree-depth.png)

Each request tab keeps its own view of the tree until a new response arrives for that tab: the depth chosen in the toolbar, the nodes you opened or closed by hand, and the JSONPath filter. Switching tabs, searching the body, going to Headers and back, switching between Pretty and Raw, or collapsing the response panel leaves them as they were. The full tree and a filtered tree each keep their own depth and their own hand-opened and hand-closed nodes, and the toolbar acts on the tree you are looking at, so clearing a filter brings back the full tree as you left it. A filter you type afterwards starts at the request's depth. A new response opens at the request's own depth again and starts without a filter. A request without a depth uses two levels (three for an MCP or GraphQL response); the Settings tab shows this as **App default (from level 2)**. A response wrapped in objects with a single key, such as `{"data": {"user": {...}}}`, opens one level deeper for each of them, up to level 4, so the content shows without expanding the wrappers. The controls are not shown for responses that are not a JSON tree, such as a body that is searched, shown as text or larger than 500,000 characters, or a JSON body with nothing nested to expand, such as `{"a": 1}`, `[1]` or `{}`.

Changing **Expand JSON responses** in Settings applies at once and starts the tree over: the depth you picked in the toolbar and the nodes you changed by hand are dropped for good, in this response and in the earlier ones of that request, and going back to an earlier setting shows that setting's level, not what the toolbar showed before. **Collapse to level** names the level the tree was showing before the change.

### Filter and search

For a JSON body, the filter field accepts a JSONPath such as `$.data[0].id` and shows only the matching value. Filter expressions such as `$.items[?(@.id == 2)]` work here, in checks and in Extract rules; they can read fields and call methods such as `startsWith`, but cannot use `constructor`, `prototype`, `call`, `apply`, `bind` or names that start with `__`. An invalid path shows an error under the field, and the clear button removes the filter. The filter runs in the background, so a slow one never holds up the app; one that runs for more than 10 seconds is stopped with a message under the field. Copy body copies the filtered text while a filter is active.

Search works in the Pretty and Raw views (the Table view has its own filter), across the whole body, also for large bodies. Press Ctrl+F while the response panel has focus, or use the search button. Type in the "Find in body" field and the matches are highlighted.

- Enter goes to the next match and Shift+Enter to the previous one.
- The counter reads "1 of 12". It shows a plus sign when the match limit of 2000 is reached.
- Escape closes the search.

### Timeline

The Timeline tab shows the total time and the number of requests, then a legend with DNS, Connect, TLS, TTFB and Download times. When the send followed redirects, a **Redirect chain** table lists each hop with its step number, status, URL and time. Each request in the chain, including redirects, has a row with its method, URL, status, total time and a bar for its phases. Open a row to see:

- The full URL that was sent, with a **Copy** button. A script can change the address at send time, so this is the one to copy when the URL field no longer matches.
- Remote address, Protocol and whether the connection was new or reused.
- TLS version and cipher, and the certificate subject and issuer.
- The **Certificate chain** the server presented: for each certificate the subject, issuer, validity dates, the names it covers (DNS names and IP addresses), serial number, SHA-256 fingerprint, key and signature algorithms. An expired certificate, or one that expires within 30 days, is flagged.
- Request headers and Response headers. A masked header has a button to reveal its value.

When the request has scripts, the timeline lists everything the send did, in order: the pre-request script, each request a script sent with `sendRequest` (indented below its script, with the same bar and details), the request itself, and the post-response script. A script row shows how long it ran, its number of console lines, and how many tests and assertions passed or failed; open it to read its console lines and test results. The total then covers the scripts and the requests. The Console tab keeps showing the same lines.

When a network simulation was on, a **Simulated network** row above the legend names the preset, the time it added, what was dropped and the seed; the phase times include the simulated delay, and a **Simulated** badge next to the status shows it in the response toolbar too. See [Simulating a slow or flaky network](secrets-and-network.md#simulating-a-slow-or-flaky-network).

On the web app, the timings were measured by the Gostman proxy, from the proxy to the target, and a notice in the tab says so.

### Console

The Console tab lists `console.log()` calls from pre-request and post-response scripts, grouped by request. Filter by level with the buttons at the top, or clear the console with the trash button.

### Visualize

Visualize shows HTML that a post-response script produced with `visualize(template, data)`. The view is sandboxed: scripts, network access, forms and navigation are blocked inside it.

## Status bar

The bar at the bottom of the window holds shortcuts to dialogs and shows state:

- Network, which opens the proxy and certificate settings. These settings exist only in the desktop app.
- Mock server and Capture, each marked "(running)" while active. See [Folders, mock server and capture](workspaces-and-mock.md).
- The Git branch, with the number of changes, when a folder is open.
- Cookies, which opens the [cookie jar](#cookie-jar).
- Preferences and the app version.

## Search everywhere

The Search tab in the sidebar, or the **Search everywhere** command in the command palette (Ctrl+K), searches in one place: the name, URL, headers, body, description and tags of saved requests, the same fields of the history entries, and the body and headers of the latest response in each open tab. Type a word to start; results appear after a short pause.

- Matching ignores case and accents, so `cafe` finds `Café`, and it works for any script. It is a plain text match, not a pattern, so no query can make the search slow.
- Each result shows its kind (Request, History or Response), the method or status, the name, and up to three matches with the match highlighted.
- Click a request to open it, a history entry to open it as a request tab, and a response to switch to its tab with the query already entered in the body search.
- The search runs in the background. It looks at the first 2 MB of each field, shows at most 200 results, and stops after 3 seconds, with a notice when the list is cut short.
- Bodies of Multipart and File requests are not searched, and responses are kept in memory only, so closing a tab or reloading removes them from the search.

## Variable dependencies

**Variable dependencies** draws which requests set a variable and which read it. Open it from the folder menu (for that folder), from the **Show variable dependencies** command in the command palette (Ctrl+K), or from the graph button at the top of the Flows tab (for every request). Each variable is a box in the middle column, with the requests that set it on the left and the requests that read it on the right. Click a request to open it.

- A request sets a variable with an enabled Extract rule, or with a script call whose first argument is a literal name: `env.set`, `env.session.set`, `env.collection.set`, `env.globals.set`, `pm.environment.set`, `pm.variables.set`, `pm.collectionVariables.set`, `pm.globals.set`, the same on `insomnia`, and `bru.setVar`, `bru.setEnvVar`, `bru.setGlobalEnvVar` and `bru.setCollectionVar`.
- A request reads a variable with `{{name}}` in its address, query, headers, body, GraphQL query and variables, gRPC message, MCP arguments, socket messages or auth, or with the matching `get` and `has` script calls. A name built at run time, such as `env.set(prefix + 'id', value)`, cannot be seen. Dynamic names (`{{$guid}}`), prompts and `process.env` names are left out, and so are names the request lists under **Vars**.
- A variable that no request sets and that no environment, global list or collection list defines is drawn with a dashed border, marked **never set**, and listed in a warning at the top.
- Variables that only come from environments are hidden until you tick **Show variables that only come from environments**.
- The graph covers saved requests and does not follow the order in which requests run, folder-level scripts or flows.

## History

The History tab at the top of the sidebar keeps what you sent. The switch under the search box chooses how it is listed: **Journal**, the default, or **By request**. Gostman remembers the choice. The tab shows a count of the requests.

### Journal

The journal lists every send on its own row, newest first. Each row has two lines: the time of the send, to the second, and the address that was sent, then the method, the status, with the reason when the send got no response, the duration, the size and, when the request has a name of its own, that name. Two sends from one tab to different addresses therefore never look alike. A long address is shortened in the middle so that its end stays visible, and the tooltip and screen readers get the whole address and the name. A heading above each day stays in view while you scroll and gives the date, with Today or Yesterday where it applies, and the number of calls of that day, for example "Today · Fri 14 Nov".

- Click a row to open its request as a tab.
- Search, the date range, the status filter and the folder and tag filters apply to the calls, so `404` finds the calls that got one. While one of them is on, the journal says how many calls match, for example "12 of 24 calls".
- The journal lists 200 calls, with **Show more** for 200 more; focus moves to the first call it adds. Search applies a moment after you stop typing. **Export CSV**, next to **Clear history**, saves every call that matches, not only the ones listed, in the format described under [Calls](#calls).

### By request

By request lists each request once, with the method, the URL, the HTTP status of its last send, in the colours of the response panel, and the time since sending (for example "5m" or "2d"). Sends that got no response are marked **No response**. Screen readers read the time in full, for example "sent 5 minutes ago".

- Click an entry to open it as a request tab.
- Search history filters by method, URL and status, so `404` finds the requests that got one. The status filter looks at the last send of each request, and **Group by date** groups the entries by the day of their last send.
- Sending the same request again moves its entry to the top and adds the send to its calls; an entry sent more than once shows the count, for example "×12". Hovering an entry shows the full date and time of the last send.

### Row actions

Every row, in both views, has one actions button (**…**), dimmed until you hover or focus the row. The same menu opens on right-click, and with Shift+F10 or the Menu key on a focused row. Its items are **Open**, **Show calls**, which opens the request with its Calls tab selected, **Copy as cURL**, for requests that have a curl form, and, set apart at the bottom, **Delete**.

- Delete takes effect at once, and a notice offers **Undo** for a few seconds. In By request it deletes the entry with all its calls ("Deleted 1 entry"); in the Journal it deletes only that call ("Deleted 1 call"), and the request goes when its last call does. The Delete key on a focused row does the same, once per press (holding it does not repeat), and focus moves to the row that takes its place (the one above when the last row went). Deleting again while the notice shows adds to it ("Deleted 3 calls"), and **Undo**, or Ctrl+Z (Cmd+Z on macOS) with the focus in the list, brings back everything it counts, each in its place by time.
- **Clear history** asks first and says how many requests and calls it deletes.
- The app keeps 1000 requests and 500 calls per request by default. Change both under **Requests** in [Preferences](preferences-and-shortcuts.md#preferences); the oldest request or call is dropped first. History also stops at 3 MB of stored entries, which only a request with a very large body can reach. Nothing is removed when you open the app: a history that is longer than the limit stays until the next send.
- Under the list, a line says how many requests are kept out of how many fit. When the list is full, by count or by size, the line says so. When it is full by count and the limit is below 10,000, a **Change the limit** button opens Preferences; it is not shown when the size is what is full, because a higher count would not help.

### Calls

The **Calls** tab of the [response panel](#tabs) shows every send of the request in the active tab, to follow how an unstable or slow API behaves over time. It is the last tab and never the one you land on, and its name carries the number of calls (99+ above 99). **Show calls** in the History menu opens a request with this tab selected, and the tab also appears for a request opened from History before you send it again.

- A request keeps its calls under its method, address and body (and its GraphQL, gRPC and MCP fields). Change one of them and the tab shows the calls of the request that matches, or **No calls recorded for this request yet** until you send it. The empty text is not shown while the first send runs.
- Each call keeps the date and time, the status, the duration and the size of the response. Calls with no response keep the time until the send failed and a short reason: **Timed out**, **Connection failed** (the server or the proxy could not be reached), **DNS lookup failed**, **TLS error** (the handshake or the certificate), **Cancelled**, **Blocked by policy** (a private address on the web app, or a host that may not be called) or **Other error**. The reason shows in the status of the call, in the list and in the tooltip of its bar. Calls saved before this version show plain **No response**.
- A line at the top sums up the calls shown: how many, the share answered with 2xx or 3xx, the median, 95th percentile and slowest duration and the average size, for example "24 calls · 92% 2xx or 3xx · median 120 ms · p95 840 ms · slowest 2100 ms · avg 1.2 KB". It wraps on a narrow panel.
- The chart puts each call at the time it was sent, as a bar as tall as its duration, coloured by status: 2xx, 3xx, 4xx, 5xx, **Other** (a response without an HTTP status, such as gRPC or MCP) and **No response**, drawn at full height so outages stand out. Calls sent too close together to tell apart are set side by side, never more than a few pixels from their time. A burst too dense for that, such as dozens of calls in one second, is drawn as thin bars packed at its time; zoom in on it to tell them apart. The status is never shown by colour alone: the tooltip, the checkboxes and the list say it in words.
- Hovering a bar shows its tooltip next to it: the date and time of the call, its status (with the reason when it got no response), the duration and the size. Clicking a bar selects its call in the list.
- The status checkboxes, with the number of calls of each kind in the period shown, the checkboxes for the reason a call got no response (shown when some did) and the duration fields (in milliseconds) filter the chart and the list. When they leave no call, **No calls match** offers **Clear filters**. Screen readers hear "Showing 12 of 24 calls" when a filter changes.
- Drag across the chart to zoom in on a period, or set **From** and **To**. **Show all** zooms back out.
- The plot is one stop for the Tab key. The Left and Right arrow keys, Home and End move between the calls in time order and show the tooltip that hovering shows, Enter selects the call in the list and moves focus to its row, and Escape clears. Escape on the selected row clears it too and moves focus back to the chart. The chart has an accessible summary: the number of calls, the period, how many were answered with 2xx or 3xx and how many with 4xx, 5xx or no response, and the median.
- The list below the chart is a table of the calls shown, newest first, with the time, the status, the duration and the size. It follows the same filters and zoom, and lists the latest 200 of them, with **Show more** for 200 more under it. Enter on the bar of an older call lists enough rows to include it.
- **Export CSV** saves the calls shown, after the filters and the zoom, as `gostman-calls.csv`. The desktop app asks where to save it; the web app downloads it. The columns are the time (ISO 8601 with the offset of your time zone), the method, the address, the status (the HTTP status, `none` for no response or `other` for a response without one), the reason for no response (`timeout`, `connection`, `dns`, `tls`, `cancelled`, `blocked`, `other`, or `unknown` for calls saved before the reason was kept), the duration in milliseconds and the size in bytes, with the header in your language. Values that contain a comma, a quote or a line break are quoted as RFC 4180 describes. Secret values and the values of sensitive query parameters in the address show as `***`. A text value that starts with `=`, `+`, `-`, `@`, a tab or a carriage return, such as an address in an imported collection, gets a leading apostrophe, so a spreadsheet does not run it as a formula.
- Entries saved before calls were recorded keep their one send, without duration or size.

## Cookie jar

Cookies set by responses are kept and sent back to the same site on later requests. Open them with Cookies in the status bar. The dialog lists Name, Value, Domain, Path and Expires. Session cookies show "Session" as the expiry. You can filter by name or domain, delete one cookie, or choose Clear all. The frontend keeps the cookies and sends them with each request; the engine holds no state between requests.

## Examples

A response can be saved as a named example for its request.

1. Send the request.
2. Choose Save as example in the response toolbar, and give the example a name. The status, such as `200 OK`, is offered as the name.
3. Open the Examples dialog with the bookmark button in the request tabs.

The Save as example button is not offered for failed requests or for gRPC, MCP and other protocol responses. In the dialog, each example has a Body and a Headers view. You can:

- Edit the body, then choose Save body or Discard. Binary bodies cannot be edited. A JSON or XML body can be formatted with the braces button or Shift+Alt+F.
- Mark an example as Serve by default. The first example saved is the default.
- Rename or delete an example.

A request keeps up to 20 examples, and an example body is limited to 2 MB. Headers named set-cookie, authorization, proxy-authenticate and www-authenticate are not saved. The mock server, which is available in the desktop app, serves these examples; see [Folders, mock server and capture](workspaces-and-mock.md).

## Code generation

Code opens the Generate code dialog. Pick a language from the list at the top:

| Language | What the snippet uses |
| --- | --- |
| cURL | `curl` |
| JavaScript | `fetch` |
| JavaScript (axios) | `axios` in an ES module |
| Node.js (http) | `node:http` or `node:https` |
| Python | `requests` |
| Python (httpx) | `httpx` |
| Go | `net/http` |
| Java and Kotlin | `java.net.http.HttpClient` |
| Java (OkHttp) | `okhttp3` |
| C# | `HttpClient` |
| C# (RestSharp) | `RestSharp` |
| PHP | the cURL extension |
| PHP (Guzzle) | `guzzlehttp/guzzle` |
| Ruby | `Net::HTTP` |
| Swift | `URLSession` with `async`/`await` |
| Rust | `reqwest` with the `blocking` feature |
| Dart | the `http` package |
| PowerShell | `Invoke-WebRequest`, for Windows PowerShell 5.1 and PowerShell 7 |
| HTTPie | `http` |
| wget | `wget` 1.19.2 or later |
| Request body | Not code: only the body, with variables and generated values filled in. This is a fresh fill: random values differ from the last send, so for the body that was actually sent use the **Request body** tab of the response. **Save as file** writes it to a file, see [Templates and encoding](variables.md#templates-and-encoding) |

Copy copies the snippet for the selected language, and the dialog opens on the language you picked last. Text is escaped for each language, so quotes, `$`, backslashes, line breaks and non-ASCII characters arrive as typed. The snippets are built from the request as the engine prepares it, so variables, inherited headers and auth appear as they are sent.

A File body and the file rows of a Multipart body are read from disk by the snippet, using the file name you attached: put the file next to the snippet or change the path. Multipart text rows are sent as form fields, and the snippet uses each language's own multipart support where it has one; Java, Kotlin, Swift and Node.js (http) build the multipart body themselves, and wget, which has no multipart option, writes the body to `form-body.tmp` first.

![The Generate code dialog with cURL selected, showing a POST with a JSON body and a bearer Authorization header](../screenshots/code.webp)
