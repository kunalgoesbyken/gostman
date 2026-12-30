# Import, export and OpenAPI specs

This page covers the Import and Export dialog, what an import does and does not change, the OpenAPI spec viewer, spec sync and linter, and the Open in Gostman link builder. Encrypted share links and generated documentation are described in [Sharing and documentation](sharing-and-docs.md).

## The Import and Export dialog

Open the dialog with the **Import / Export** button in the header or the **Import data**, **Export data** and **Share collection** commands in the command palette. It has three tabs: **Import**, **Export** and **Share**. The Share tab is covered in [Sharing and documentation](sharing-and-docs.md).

![The Import tab with Choose files and Choose folder, the format options and a box to paste content](../screenshots/import.webp)

## Importing

You can bring data in four ways:

- **Choose files** or **Choose folder**.
- Drop files, a folder or a `.zip` on the drop area.
- Paste content into the text box (**Content to import**).
- Paste a web address, such as the address of an OpenAPI spec, into the same box; Gostman fetches it. Choose **Open spec file** to pick a spec on disk (desktop app only).

Gostman reads the content after a short pause and shows a summary before anything is added. Nothing changes until you choose **Import**.

### Supported formats

| Format | Notes |
| --- | --- |
| Postman | Collections (v2.0 and v2.1), the YAML folders of Postman 12's local mode (Collection v3), environments, globals and the JSON file of Postman's **Export data**. Collection variables become collection variables; collection and folder auth and scripts become [folder settings](folder-settings.md) and requests inherit them. Globals become a global environment in the app; `gostman import` adds them to the collection variables in `gostman.yaml`. See [Coming from Postman](coming-from-postman.md) |
| OpenAPI | OpenAPI and Swagger specs |
| Insomnia | Insomnia exports |
| HAR | HAR captures |
| WSDL | WSDL services |
| Bruno | Bruno collections in `.bru` or YAML (OpenCollection), as a folder, a `.zip` or one exported file |
| .http files | VS Code REST Client and JetBrains HTTP Client `.http` and `.rest` files, with their environments. See [.http files](#http-files) |
| Hoppscotch | Collections (a JSON array of collections, nested folders) and environments. `<<name>>` becomes `{{name}}`. See [Other tools](#other-tools) |
| Firecamp | Collection exports (`*.firecamp_collection.json`). See [Other tools](#other-tools) |
| Thunder Client | Collection and environment exports (`thunder-collection_*.json`) |
| HTTPie | HTTPie for Web collection exports |
| Hurl | `.hurl` files: one folder per file, `[Asserts]` become assertion rows and `[Captures]` become extract rules |
| RAML | RAML 1.0 files, built from the resources and their methods |
| API Blueprint | `.apib` files and Markdown with `FORMAT: 1A`, built from the actions |
| curl | One or more curl commands, pasted or in a `.sh`, `.curl` or `.txt` file. Each command becomes a request; a `# comment` line right above a command names it, so the curl script Gostman exports imports back with its names. Commands can run over several lines with `\`, `^` or a backtick. `;`, `&&`, `||` and `|` end a command, so `curl https://api.example.com/x; echo done` and `curl ... | jq .` each give one request; a single `&` stays part of the address. A `.sh` file, or pasted text that starts with `#!`, may hold other lines such as `set -e`, which are skipped. Pasted text that does not start with `#!` must begin with the curl command and an address (`curl is great` is not a request), and a `.md` file is never read as curl. A leading `NAME=value`, `sudo`, `env`, `time`, `command`, `exec` or `nohup` is ignored. `--negotiate` becomes the Kerberos (Negotiate) auth, with the user and password of `-u user:password` when there are any; `--digest` and `--ntlm` with `-u user:password` become Digest and NTLM auth, whatever the order of the flags, and the last of `--basic`, `--digest`, `--ntlm`, `--negotiate` wins. `--anyauth` stays Basic, because Gostman cannot ask the server which method it prefers. A command inside another shell command (`X=$(curl ...)`, a `for` or `if` block, `xargs curl`) is listed as not imported, because it may run several times or not at all; put it on a line of its own. `$NAME` and `${NAME}` outside single quotes become `{{NAME}}`, so the script Gostman exports round-trips; `$(...)`, `$1`, `$$` and `${NAME:-x}` are kept as written. A here-document (`<<EOF`) is skipped, and when the command has `-d @-` or `--data-binary @-` its text becomes the body. An unclosed quote loses only its own command; the commands before it are imported and it is listed as not imported. Up to 20 commands that could not be imported are listed, then one line with the count of the rest. `-k`, `--resolve`, `--connect-to`, `--cacert`, `--capath`, `--cert`, `--key`, `--unix-socket` and `-T` are not imported, and the import names the ones a command used. Redirects follow the command as curl does: with `-L`, `--location`, `--location-trusted` or `--follow` the request follows redirects, and without one of them it does not (the request's **Follow redirects** setting is off), so the 3xx answer is what you see. `--no-location`, `--no-location-trusted` and `--no-follow` switch following off again, the last one in the command wins, and `--max-redirs 0` stops redirects too. A command with none of these switches, such as one copied from the browser's network tab, gets one note saying so and where to turn **Follow redirects** on, even when a whole script is imported. `--location-trusted` follows like `-L`: Gostman never sends credentials to another host. `--max-redirs` with another number is named as not imported, because Gostman stops after 10 redirects. Files sent with `-F name=@path` are reported |
| Gostman | Gostman exports and share links |

Request tags are carried over from Bruno (`tags` in a `.bru` file's `meta` block, or `info.tags` in OpenCollection YAML) and from the `tags` of an OpenAPI operation, which also still pick the folder. Postman, Insomnia, HAR and WSDL files have no request tags.

The **Format** list defaults to **Detect automatically**. Choose a format yourself when detection picks the wrong one. When pasted text is none of these, Gostman names what it looks like when it can, with the next step: a wget, HTTPie or PowerShell command, JavaScript `fetch()` or axios code, or Python `requests` code (copy the request as cURL instead), a Postman API key (Gostman does not read from the Postman API: export the collection as v2.1 and import the file), or JSON that is not valid, with the line. The JSON a Postman API call returns for one collection or environment (`{"collection": {...}}` or `{"environment": {...}}`) imports as it is; a Postman v1 collection asks you to export it again as Collection v2.1. A curl command pasted into the address bar of a request fills that request; when it reads files, the paths are listed and you are asked first, see [Pasting curl commands](requests-and-responses.md#pasting-curl-commands).

When you pick HAR, or the files you read include a HAR capture, a **Leave out images, fonts, styles and scripts** checkbox appears. Chosen entries are listed under **Left out** in the summary.

### Files and folders

- The file picker accepts `.zip`, `.json`, `.yaml`, `.yml`, `.xml`, `.wsdl`, `.xsd`, `.har`, `.bru`, `.http`, `.rest`, `.hurl`, `.raml`, `.apib`, `.md` and Gostman share files.
- A folder or archive is searched for importable files with those extensions. Hidden paths (any segment starting with a dot) and `node_modules` are ignored. `gostman import` also reads `.sh` and `.curl` files in a folder; a `.sh` file with no curl command in it is left out without a message.
- Up to 5,000 files are read. Each file and the files together are limited to 10 MB in the web app and to 128 MB in the desktop app and in `gostman import`, and the dialog or the command reports the limit when you go over it. gRPC requests that use the same `.proto` files share one copy of that limit: the files count once toward 32 MB, and the requests together carry at most 64 MB of them. The summary names the requests that did not get their `.proto` files. A large export takes a while to read and add (about 15 seconds for 30 MB, about a minute for 100 MB) and can use up to 40 times its size in memory while it does, so a 100 MB file needs about 4 GB free. The time to read a YAML file grows in step with its size, however many paths or other entries sit side by side in it. An import keeps every request and folder up to one item for each KiB of the size limit (131,072 items at 128 MB, 40,960 in the web app), and the summary says "Only the first N items were read; the rest were left out" when a file holds more.
- Files must be text. A binary file is refused with a message naming it.
- With several files, the summary lists each file with its detected format and a total line.

### Other tools

These importers read the file as it is and report what they leave out in the import summary. Like every import they add data only: auth tokens are never carried over, TLS verification is never turned off, and scripts are kept and reported.

- **Hoppscotch:** `pw.*` scripts are kept as written and need rewriting; collection headers and auth become folder settings, and `inherit` auth is inherited. GraphQL collections and file bodies are not imported.
- **Thunder Client:** the tests `res-code`, `res-body`, `res-header` and `json-query` become assertion rows; other test types are left out and named. OAuth 2 and other unsupported auth types are named in a warning.
- **Firecamp:** the `collection`, `folders` and `requests` of an export become nested folders and REST requests, in Firecamp's order, with URL (query included), method, headers, JSON, XML and text bodies, and scripts kept as written (they call `fc.*` and need rewriting). Auth, form and file bodies and WebSocket, GraphQL and Socket.IO requests are left out and named in the summary. Only the REST shape was checked against a real export.
- **HTTPie:** requests, nested collections, basic, digest, bearer and API key auth, JSON, text, form and GraphQL bodies.
- **Hurl:** `status`, `header`, `jsonpath`, `body`, `duration` and `url` queries with the common predicates (`==`, `!=`, `<`, `>`, `contains`, `startsWith`, `endsWith`, `matches`, `exists`, `isEmpty`, `count`) become assertion rows, and the `HTTP 200` line becomes a status check. `jsonpath`, `header`, `cookie` and `status` captures become extract rules with the session scope. `xpath`, `regex`, `bytes`, `sha256` and other filters are left out and named. Requests keep Hurl's rule of not following redirects unless `[Options]` has `location: true`; `insecure` and other options are not imported. `{{newUuid}}` becomes `{{$guid}}`.
- **RAML 1.0** and **API Blueprint:** the base URI or `HOST` becomes the `baseUrl` collection variable. Query parameters, headers, example bodies and basic auth are kept. Types, traits, resource types, response definitions and `!include` files are not imported.

To move over from one of these tools, export the collection and its environments to a file from the tool, then import the files together; environments come across as Gostman environments and `{{name}}` placeholders replace the tool's own variable syntax where it has one (Hoppscotch `<<name>>`). For Hurl, import the folder that holds the `.hurl` files: each file becomes a folder. Importing a folder reads `.hurl`, `.raml` and `.apib` files; a Markdown API Blueprint has to be picked as a file.

Not read, and what to do instead:

- **Paw and RapidAPI for Mac:** the `.paw` file is an undocumented binary project, so it is not read. Use the tool's export to Postman, HAR or curl and import that.
- **Restfox:** there is no importer of its own. An export in the Insomnia v4 shape (`_type: export` with `resources`) is read as an Insomnia export, and a Postman or OpenAPI export from Restfox works too.

### .http files

Files ending in `.http` or `.rest` are always read as request files. Pasted text, or a file with another extension, is read as one only when its first request starts with a method and an address, such as `GET https://api.example.com/users`, or with a method and a path, such as `GET /users HTTP/1.1`, followed by a `Host` header (the raw request text of Postman's **HTTP** code snippet). The address of a path request is `https://` plus the `Host` value; it is `http://` when the host is `localhost`, a loopback address or has port 80, and a port 80 or 443 is dropped. The `Host` header is removed, since the address now carries it, and the summary says the scheme was assumed.

- Each file becomes a folder named after the file. Files in subfolders keep that layout, so `users/admin.http` becomes the folder `admin` inside `users`.
- Requests are separated by `###`. The name is the text after `###` or a `# @name` (or `// @name`) line; a request without one is named after its method and address. Other `#` and `//` lines before the request line become its description.
- A line with only an address is a `GET`. `HTTP/1.1` at the end of the request line is ignored, and the lines after it that start with `?` or `&`, or are indented and start with `/`, continue the address.
- Headers run until the first blank line and the body runs to the next `###`. The body type comes from `Content-Type`: JSON, XML, text, form fields and multipart parts are read into their own body types. A `Content-Type` that matches what Gostman sends for that body type is dropped.
- `Authorization: Basic user password` (or `user:password`), `Digest user password` and `Bearer token` become the request's authentication.
- `X-Request-Type: GraphQL`, or the JetBrains `GRAPHQL` method, makes a GraphQL request: the query, then a blank line and the variables as JSON.
- `# @no-redirect` and `# @timeout` (seconds, or with `ms`, `s` or `m`; 0 means no timeout) set the request options. `# @prompt name` turns `{{name}}` in that request into the prompt `{{?name}}`.
- File variables (`@name = value`) become variables of the file's folder.
- A REST Client request variable such as `{{login.response.body.$.token}}` or `{{login.response.headers.Location}}` adds an extract rule to the `login` request and is replaced with the variable it fills, here `{{login_token}}`. References to `.request.` values or XPath queries are kept as written and listed in the summary.

System variables are rewritten to Gostman's dynamic variables where one exists:

| In the file | In Gostman |
| --- | --- |
| `{{$guid}}`, `{{$uuid}}`, `{{$random.uuid}}` | `{{$guid}}`, `{{$uuid}}` |
| `{{$timestamp}}`, `{{$isoTimestamp}}`, `{{$datetime iso8601}}` | `{{$timestamp}}`, `{{$isoTimestamp}}` |
| `{{$randomInt}}`, `{{$random.integer}}` | `{{$randomInt}}` |
| `{{$randomInt 1 10}}`, `{{$random.integer(1, 10)}}` (upper bound not included) | `{{$randomInt(1,9)}}` |
| `{{$random.email}}` | `{{$randomEmail}}` |
| `{{$processEnv NAME}}`, `{{$dotenv NAME}}`, `{{$env.NAME}}` | `{{process.env.NAME}}`, read from the workspace's `.env` file |

Others, such as `{{$datetime rfc1123}}`, offsets like `{{$timestamp -1 d}}`, `{{$aadToken}}` and the JetBrains `{{$random.*}}` generators, are kept as written and listed in the summary.

Environments come from:

- `http-client.env.json` and `http-client.private.env.json` (JetBrains). Each top-level name becomes an environment, and values from the private file are added to it and marked secret. Values that are objects, such as JetBrains auth settings, are left out with a note.
- A `settings.json` with `rest-client.environmentVariables` (REST Client). Each environment gets the `$shared` values, and `{{$shared name}}` is replaced with the shared value. Comments and trailing commas are allowed. Folders that start with a dot are not searched, so add `.vscode/settings.json` to the import yourself.

JetBrains response handlers (`> {% ... %}`) become post-response scripts and pre-request handlers (`< {% ... %}`) become pre-request scripts. Common calls are rewritten: `client.test` to `test`, `client.assert(value, message)` to `expect(value, message).to.be.ok`, `client.global.set` and `get` to `env.set` and `env.get`, `request.variables.set` and `get` to `env.session.set` and `env.session.get` (session values, never saved), `client.log` to `console.log`, `response.body` and `response.status` to `res.body` and `res.status`, and `response.headers.valueOf(name)` to `res.getHeader(name)`. Anything else is kept as written and listed in the summary.

Not imported, and listed in the summary: bodies read from files with `< path` (the request keeps the file name, attach the file again), response handlers in separate `.js` files, `>>` response redirects and `WEBSOCKET` and `GRPC` requests.

### The import summary

The summary reads, for example, `name: Postman file, 12 requests, 3 folders and 2 environments`. It counts requests and folders, and environments, variables and folder settings when there are any. Below the counts it can show:

- Warnings, in the warning colour.
- A **Left out** list of what was skipped.
- For an OpenAPI spec loaded from pasted text, a note that sync is available only for specs loaded from an address or an opened file, and for a spec with more than 10,000 operations, a note that it is linked for response checks only.

For an OpenAPI spec the summary also has a **Browse** button that opens the spec viewer before you import.

When you confirm, an **Import complete** message states how many requests, folders and other items were added, with any notes. While a large import is added, a line in the corner shows the step and how many requests it has reached (**Preparing requests**, **Checking requests for scripts and file reads**, **Adding** and, for a spec, **Linking requests to the spec**). The window keeps responding between the steps; adding the requests to the collection at the end is one step that can still take a moment for tens of thousands of requests.

### Importing a collection you already have

When a collection in the import looks like one you already have, Gostman asks before it adds anything: **Update it** or **Add a copy** (**Cancel** leaves everything as it was, and the Import window stays open). The question says, for each collection, how many requests are new, how many it would update, how many of yours it keeps and how many are not in the file.

A collection matches when a top-level folder has the same name (capital letters do not matter) and at least one request pairs up with one in the file. Requests pair by folder path, method and name; then, for what is left, by folder path, method and address (a request that was renamed); then by method, name and address anywhere in the collection (a request that was moved, which stays where you put it). Requests outside any folder, such as a single cURL command, are matched with your requests outside folders. If several of your collections fit, the one with the most matching requests is updated and the question says how many there are. Gostman does not use the ids that some formats carry, because the importer does not keep them.

An update never deletes anything and never overwrites your work:

- A request that is the same as in the file is left alone. A request you have not changed since you imported it takes the version from the file, but keeps its place, its saved examples and its id. Gostman knows what you have not changed because it remembers, on this device, what each import brought. A collection that was imported before it did so has no such record, so a request that differs from the file is kept as it is and counted.
- A request you changed, or that has unsaved edits in an open tab, is kept as it is. When the file changed it too, the file's version is added next to it as **name (from file)**.
- A request that is only in the file is added to the matching folder, and new folders are created. One you deleted from the collection after importing it is not added back.
- A request that is not in the file any more stays, and the question counts it.
- The description, notes and checks of a folder you have are filled in only where yours are empty. New variables of a folder are added, and the ones you have keep their values.
- One rule decides what an update may change on its own: a name or an address your requests may already depend on never changes meaning without the second question, **Apply these settings from the file?** That question lists the scripts, authentication and headers of a folder, the scripts, authentication, headers and variables of a request that change a name it already has, the address of any request you already have (for a local MCP server, its whole command), and every variable whose name is already used around it: in the folder itself, a parent or child folder, a request under it, the collection, any environment or the globals. It covers folder variables and collection variables, variables that join an environment of the same name, and variables that join the globals. A name counts as used when a request, folder, environment, global or session variable mentions it anywhere, including inside another variable's value or in a form such as `{{$urlEncode(name)}}`. A new environment from the file that would become the one in use is listed too: a collection's first own environment, the first shared environment, or the first global environment. When the update, with the second question answered **Leave them out**, would still change what a request you already have resolves to (its address, headers, body, authentication or anything else it sends), every variable and environment of the file is held, so **Leave them out** never moves a request or changes a value it sends. Nothing is applied unless you choose **Apply them**; **Leave them out** updates everything else; **Cancel** stops the update. The same goes for the collection's own scripts, authentication, headers and variables. The scripts and OAuth question that comes first still applies to what the file carries.
- Names that are new everywhere (a new variable that no request uses yet, a new environment that stays unused, a new request) are added without the second question. An update never makes an environment from the file the one in use, and it adds the marks of a variable (secret, off) only for variables it adds, never for one you have.
- Environments, collection variables and flows are merged the way a normal import merges them, and a flow with a name you already use is not added again. A link to another request in the file follows the request it was paired with, so an unchanged link stays unchanged, and a link that now points at another request is judged on that request's address, sign-in and scripts. Two folders in the file that match the same folder of yours (the same name, or names that differ only by capitals) do not both update it: the first updates it and the other is added as a new collection. Requests that sit outside any folder in two different files are kept in the same record, so updating from the second file does not forget the first. A variable list is changed only by adding the variables it lacks, and the values it already has keep their exact text.

Before you choose, the question names every address that a request would be sent to after the update and did not use before, up to ten. Gostman works the address out with the request's own variables and with the state the update would leave, whichever answer you give to the second question. An address written with a variable that cannot be resolved is shown as written.

The update is one step in the undo list of the collection tree: the notice has **Undo**, and Ctrl+Z takes back what the update did. It takes back only what is still as the update left it: a request, folder, folder setting, environment, flow, variable list or collection setting that you changed, saved or edited in an open tab since is kept, and a folder that now holds something of yours is not removed. The notice says how many changes were kept. Redo puts back only what is still as the undo left it. After **Add a copy** the file is added as a second collection, as before.

### What imports never do

Imports are untrusted input, as described in the project notes:

- They only add data, unless you choose **Update it** for a collection you already have (see above). An imported item never overwrites an existing one by id; items that clash get new ids.
- They never disable TLS verification. If a request in the file turned verification off, it is kept on and a warning names up to five such requests.
- They never carry OAuth tokens.
- They never carry secret manager references, whether from a Gostman export or from the external secrets of a Bruno or OpenCollection environment. A crafted file could otherwise point a variable at a path in your vault and send the value to an address of its choosing, so the reference is removed, the variable is kept and marked secret, and the summary names each one (with the Bruno provider and path); pick the connection and path again with the key icon on its row.
- Folders in a loop or nested deeper than 32 levels are moved to the top level, with a warning.
- The collection variables of a Postman, Bruno, Insomnia, OpenAPI or WSDL import belong to the folder the import creates (**Environments**, **Collection variables** under the collection's name while one of its requests is open), so they never mix with another collection's, in the app's own storage and in a folder workspace alike; a folder workspace and `gostman import` keep them in that folder's `folder.yaml`. A Gostman export brings each collection's own list the same way, and its shared collection variables are added to the shared ones; a variable you already have keeps its value. If those are not valid JSON, the variables are skipped with a note. The base environment of an Insomnia collection is imported as its collection variables. A Postman collection variable of type **secret**, or a private or confidential value of an Insomnia base environment, is marked secret, so its value stays on this device and out of exports; `gostman import` writes only its name.
- The **Protected** mark of an environment (see [Protected environments](variables.md#protected-environments)) is kept by Gostman exports and imports and by the YAML files of a folder workspace. Postman, Bruno, Insomnia and the other formats have no field for it, so the mark does not leave Gostman in them and an environment imported from them starts unprotected. A global environment cannot be protected.
- Environments that come with a Bruno or Insomnia collection belong to the folder the import creates, so the `Local` of a second collection stays its own; the summary says which collections they belong to. Postman environment files imported together with one Postman collection belong to it too; with no collection or several, they are shared by every collection, as are globals and `.http` environments. See [Environments per collection](variables.md#environments-per-collection). In a folder workspace every environment is shared.
- A shared environment with the name of a shared one you already have is added to it: new variables are added and the ones it already has keep their values, and the summary names the environment. An environment whose variables are not valid JSON is skipped by name. When the shared environment in use has no variables, such as the empty **Default** of a new collection, the first imported shared environment is put in use.
- An import never changes the settings that apply to your other collections. In the app's own storage, the **Settings for all collections** of a Gostman export or share link go to the imported collection's own **Collection settings**: when every top-level folder of the import has empty settings and no request sits outside them, each of those collections gets a copy; otherwise the import is placed in a new collection, **Imported collection**, that carries them. The summary says where they went. In a folder workspace, which is one collection, they become its **Collection settings** in `gostman.yaml` only when those are empty, see [Folder and collection settings](folder-settings.md). `gostman import` of a Gostman export writes them to the new `gostman.yaml`: headers, auth without tokens, scripts and checks.

### Scripts and OAuth 2.0

Scripts, OAuth 2.0 settings, local MCP commands and file reads are kept when you import them, but you decide first. If the import contains any request, folder or collection setting that carries them, Gostman asks before adding anything, says how many items carry what, and lists the files the import would read from this computer (the first ten, then how many more). When there is only one kind, the prompt is named after it, such as **Import the scripts?**, with **Import with scripts** and **Import without scripts**. With several kinds it reads **Review before importing**, with **Import everything** and **Import without them**. Choosing to import without them adds everything else and notes what was left out. The summary then drops the notes about what you left out, such as how imported scripts were translated, and shows its warning sign only when something else needs your attention. **Cancel** imports nothing and returns to the import dialog with your content still in it.

In a folder you have not trusted yet, imported scripts, OAuth 2.0 settings, local MCP commands and file reads stay switched off until you trust it, see [Trust](collections-and-git.md#trust).

### Share links

Pasting a share link, or choosing a share file, shows a preview with the requests, folders and environments. A share protected with a passphrase asks for it, and a file sent without its key asks for the key. Variables you already have keep your values. The preview also lists the files the share would read from this computer. Shared imports go through the same prompt for scripts, OAuth 2.0 settings, local MCP commands and file reads. Creating shares is covered in [Sharing and documentation](sharing-and-docs.md).

## Exporting

The **Export** tab previews the content, shows how many requests, folders and environments the collection has, and offers a copy button and **Save file**. With more than one collection, **Collection** exports one of them, with its own and the shared environments, or all of them; the file is named after the collection. A secret scan runs on the collection and shows a notice when it finds credentials; it does not block the export, see [Notices in Share and Export](runner-load-and-scan.md#notices-in-share-and-export). The preview shows the first 20,000 characters; the saved file is complete.

![The Export tab with All collections and the Gostman backup format selected, Copy and Save file buttons, a note that secret values are left out, and the export preview](../screenshots/export.webp)

| Format | What you get |
| --- | --- |
| Gostman | Full backup: requests, folders and every environment, with the collection each one belongs to, the global environments (the one in use first) and the collection variables: the shared ones as the `variables` object and each collection's own with its folder. Values of variables marked secret and OAuth tokens are left out; the secret marks are kept. The app, `gostman run` and `gostman import` read this file, and also older exports that wrote `variables` as a JSON string |
| Postman | Collection v2.1 with the variables in use, except secret ones, as collection variables, scripts and checks adapted to run in Postman, saved examples, and the auth, scripts and variables of folders and the collection. Insomnia imports this file too |
| OpenAPI JSON | OpenAPI 3.0 description of the HTTP requests. A QUERY request is left out, because OpenAPI 3.0 has no `query` operation. A second request with the same method and path becomes another example of that operation's body when it has one to add, and is named in the summary when it has not |
| OpenAPI YAML | OpenAPI 3.0 description of the HTTP requests. A QUERY request is left out, because OpenAPI 3.0 has no `query` operation. A second request with the same method and path becomes another example of that operation's body when it has one to add, and is named in the summary when it has not |
| Markdown | Readable API documentation |
| HTML docs | One self-contained page to publish or print. Credentials are left out and variables stay as `{{name}}` |
| Bruno | A folder of `.bru` files with environments, saved as a `.zip`. Collection and folder headers, auth, variables, scripts, checks and docs go into `collection.bru` and `folder.bru`; a single top-level folder becomes the collection. A request or folder named `folder`, `collection`, `environments` or `node_modules` gets a number added (`folder (2).bru`), so it never replaces one of Bruno's own files. Scripts and checks are adapted to run in Bruno. A request with a method Bruno has no block of its own for, such as QUERY, PURGE or PROPFIND, is written as an `http` block with a `method:` line; Bruno reads that from version 2.11 on, and an older Bruno cannot open the file |
| curl script | One curl command per request. Kerberos (Negotiate) auth becomes `--negotiate -u :`. Credentials become environment variable placeholders, and the variables to set are listed at the top. A request that follows redirects gets `-L`, so the script follows them again when imported. A command whose address has `[`, `]`, `{` or `}` outside `{{variables}}`, such as `?ids[0]=1`, gets `--globoff` so curl sends it as written |
| HAR | HTTP Archive 1.2 with the requests and no responses. Basic auth is written as an `Authorization: Basic` header with the user and password in Base64. When the user name or the password is a `{{placeholder}}`, the header holds `user:password` in plain text (`Basic alice:{{PASSWORD}}`), because Base64 would hide the variable; that is not a valid Basic header until the placeholder is replaced and the text is encoded. A header you set yourself under the name `Authorization` is replaced by the sign-in header, as when the request is sent. Digest auth has no header form and is named in the summary |
| .http files | Requests for VS Code REST Client and JetBrains HTTP Client, one file per folder, with environments in `http-client.env.json` |
| Hurl files | One `.hurl` file per folder. Assertion rows become `[Asserts]` after `HTTP *`, extract rules become `[Captures]`, forms and multipart bodies use `[Form]` and `[MultipartFormData]`, a request that follows redirects gets `location: true`, and Kerberos (Negotiate) auth gets `negotiate: true` (its username and password are not written); an `[Options]` entry `negotiate: true` imports as Kerberos (Negotiate) auth. Basic auth becomes a `[BasicAuth]` section, which Hurl sends as a real Basic header, when the user name uses only letters, digits, `_ - . [ ] @ $` and `{{variables}}` and does not start with `[`; any other user name is written as an `Authorization: Basic` header instead. Digest auth is named in the summary as left out, because the Hurl pages do not say which version reads `digest: true` in an `[Options]` section. Values are written with Hurl's escapes (`\#`, `\\`, `\n`, `\t`, `\u{20}` for a space at either end), and the same escapes are read back. Scripts, environments and rows Hurl cannot express are left out, with a comment for each left-out row, and the summary names the checks, extract rules and bodies among them |

[Linked requests](collections-and-git.md#link-a-request-in-another-place) are written as links only by the Gostman backup format, and only when their source is in the same export. Every other format, and a Gostman export of one request, a shared folder or a collection that leaves the source outside, writes the link as a full copy of the source request under the link's name. A link whose source is missing is left out, and the export names it.

The extra parameters of OAuth 2.0 are kept by the Gostman, Postman and Bruno exports (`authRequestParams`, `tokenRequestParams` and `refreshRequestParams` in Postman, the `additional_params` blocks in Bruno). A row sent as a token request header is written for both the token and the refresh request.

Headers set on a folder or on the collection are kept by every export. Postman, OpenAPI, HAR, curl script, .http and Hurl have no place for headers on a folder, so the export writes the inherited headers into each request that gets them, and the summary says how many requests received them. A header a request sets itself, or switches off, wins over the folder's the way it does when you send the request; in OpenAPI, HAR, .http and Hurl exports the inherited sign-in settings are written into the requests as well.

An export names in its summary what it leaves out, with the reason: gRPC, WebSocket and MCP requests in formats that have no form for them, request bodies that are a file in formats that cannot carry one, saved examples outside the Gostman and Postman formats, sign-in types a format has no field for, and header, variable or capture names a format cannot write. The summary groups each kind with a count and a few names. Scripts, checks, extract rules and request variables are written only by the formats that have a place for them (Gostman, Postman and Bruno, and Hurl for checks and extract rules); the other formats leave them out without listing them. A HAR export writes API key, bearer and basic sign-in settings as headers or query parameters, and keeps secret values as placeholders unless you choose to include secrets. A request with a body line or a row that the .http or Hurl format cannot hold is named in the summary as well as in a comment in the file. Methods are written in upper case; a method a format cannot write (an empty or invalid one, or one with a character Hurl does not allow, such as `M-SEARCH`) is written as GET and named in the summary. Importers read any method made of letters, digits and the characters `! # $ % & ' * + - . ^ _ ` | ~` that starts with a letter, up to 16 characters.

Gostman, OpenAPI and Bruno exports keep request tags. Bruno only reads tags made of letters, digits, `_` and `-`, so other tags, such as ones with spaces, are left out of a Bruno export.

Postman, curl script and HAR exports keep the order the sidebar shows, with requests above or between folders where you put them, and .http files list each folder's requests in that order. Bruno lists folders before requests, so the Bruno export keeps the order within each kind and the export summary names the requests that will run after a folder there. Imports keep the order of the source; see [Order of requests and folders](collections-and-git.md#order-of-requests-and-folders).

A placeholder with a [default value](variables.md#default-values), such as `{{port:-3000}}`, is exported as something that works in the target: the curl script writes a shell default (`${port-3000}`), and the other formats write the default itself when the collection defines no variable called `port`, or `{{port}}` with a warning that the default was left out when it does. The summary counts both.

An export leaves out requests that sit in folders nested deeper than 32 levels, and a warning says how many.

For Bruno, curl script, HAR and .http exports, an **Include credentials** checkbox is off by default. Off, passwords, tokens and secret-named headers or variables are replaced with `{{NAME}}` placeholders. On, credentials are written into the file in plain text.

### Scripts and checks in Postman, Bruno and Insomnia

Postman and Bruno exports turn scripts and checks into something the other tool runs, so a team where some people use Gostman and others use Postman, Bruno or Insomnia keeps one set of tests.

- **Scripts stay as you wrote them.** When a script uses a Gostman name the other tool does not have, such as `env`, `utils`, `sendRequest` or, for Postman, `req`, `res`, `test` and `expect`, a few lines at the top define that name with the tool's own API, holding only the parts the script uses:

  ```js
  const env = {
    set: (name, value) => pm.environment.set(name, value),
  };
  const res = {
    status: pm.response.code,
  };

  env.set("lastStatus", res.status)
  ```

  Bruno already has Gostman's `req`, `res`, `test` and `expect`, so a Bruno script usually needs only `env` defined. A script written in the tool's own API, such as `pm.*` for Postman, is exported unchanged. A script that calls another tool's API is first translated as an import from that tool would translate it, then exported like any Gostman script: in a Bruno export, `pm.*` and `insomnia.*` calls become Gostman's API and then Bruno's, so `pm.test`, `pm.expect` and `pm.response.json()` become Bruno's `test`, `expect` and `res.body`, and `pm.environment.set` becomes `env.set` with `env` defined by `bru.setEnvVar`. A Postman export does the same for `insomnia.*`. Calls with no translation, such as `pm.cookies.jar()`, stay as written and are listed in the summary. In a Postman export, a script that uses `await` outside a function is wrapped in an `async` function, because newman does not allow `await` there; the lines at the top then define every helper they use, such as `cryptoJs` for `utils.md5`, even when your script declares one of the same name inside the wrapper.
- **Checks become the tool's own checks, and keep Gostman's meaning.** In Postman each assertion row becomes a `pm.test` named like the row, for example `res.status equals 200`; a row that is turned off becomes a skipped test. **equals**, **does not equal** and **is one of** compare as Gostman does: plain values as text, so `eq 200` passes when the API returns `200` or `"200"`, and objects and lists as JSON; **is empty** also passes for a missing or null value; **contains** looks for the value in a list, or in the text of anything else; **has length** counts the keys of an object; **is not empty** passes for a number. In Bruno, a row stays a row in the `assert` block only when Bruno is known to judge it the same way for any response. That covers `res.status`, `res.responseTime`, `res.headers` and `res.body` paths with: **equals** and **is one of** with plain text, or with numbers on `res.status` and `res.responseTime`; **does not equal** with plain text on `res.status`, `res.responseTime` or a header; `gt`, `gte`, `lt` and `lte` with a number on `res.status` and `res.responseTime`; **contains** with plain text that is not part of `true`, `false`, `null`, `undefined` or a number; **matches** with a pattern that has no slashes around it and does not match `undefined`; **is defined** and **is undefined** on `res.status`, `res.responseTime` or a header; and **is null**, **is a number**, **is a string**, **is a boolean** and **is an array**. Everything else becomes a test in the `tests` block that compares as Gostman does, because Bruno compares the type (`eq 200` on a body field that holds `"200"`), checks **has length** on lists and text only, fails **is empty** on a missing value and **is not empty** on a number, and fails **starts with**, **ends with** and **does not contain** on values that are not text. **is true**, **is an object**, **matches schema** and every folder and collection row are tests too. Rows that are turned off stay, turned off, in Bruno's `assert` block. `{{variables}}` in an expected value, including values from a data file, are filled in when the check runs.
- **Extract rules keep filling variables.** Postman has no extract rules, so each rule becomes one line at the top of the post-response script, where it runs before your script as it does in Gostman. A rule without a scope sets a collection variable, which Postman keeps between sends; a **session** rule sets a run variable and an **environment** rule sets the active environment:

  ```js
  pm.collectionVariables.set("token", pm.response.json().access_token);
  pm.variables.set("trace", pm.response.headers.get("X-Trace"));
  pm.environment.set("sid", pm.cookies.get("sid"));
  ```

  In Bruno, rules become post-response vars, such as `token: res.body.access_token`, `trace: res.headers["x-trace"]`, `code: res.status` and `sid: bru.cookies.get("sid")`; turned-off rules stay turned off. Bruno's vars last for the run, so a rule that writes to the environment becomes a `bru.setEnvVar(..., { persist: true })` line at the top of the post-response script instead. A JSON body path must be a plain path such as `$.data.items[0].id`; a rule that searches or filters, such as `$..id`, cannot be written as code and is listed in the summary.
- **Saved requests are found by their path in Bruno.** Bruno's `bru.runRequest` needs the request's path from the collection's root, such as `auth/Log in`, where Gostman's `sendRequest("Log in")` uses the name. The definition of `sendRequest` in a Bruno export holds the paths of the requests the script sends, so requests in folders and requests whose names are not valid file names are found. A name that matches no request in the collection is listed in the summary. Values from a data file are filled into the address and body of a request a script builds, as Gostman does.
- **The summary under the format says what to check.** Its heading counts the things that will not work in the other tool, such as `res("..id")` queries in Postman, `req.setTimeout` in Postman, `visualize` in Bruno and `pm.*` calls a Bruno export could not translate, each with its place, line and reason. Below it, **What changed** counts the scripts that needed no change, the scripts rewritten from another tool's API, the names that were defined, the rows that became tests and the extract rules that became script lines or vars. `gostman export` prints the same lines, prefixed with `note:` and `warning:`.
- **Importing the file again gives your scripts back.** The lines that define the Gostman names are recognised and removed, as long as nobody edited them, and the scripts read as they did in Gostman. The extract lines an export wrote come back as extract rules, with their scope; Bruno vars come back as session rules. Checks come back as assertion rows, whether they were exported as Bruno assertions or as tests, including turned-off rows exported as skipped Postman tests. Checks of folders and the collection come back as test code in the post-response script, which runs the same.

Insomnia has no export format of its own here: it imports the Postman file and runs its `pm.*` scripts. The file carries no globals: the global values in use become collection variables, and `env.globals.get` reads them from there when no global has that name.

### .http export

Each folder with requests becomes a `.http` file named after it, inside a folder for each parent folder; requests outside any folder go to `requests.http`. One file is saved as it is, several as a `.zip`.

- Each file starts with `@name = value` lines for the collection and folder variables that apply to it. Variables with secret-looking names or several lines are left out.
- Each request has a `###` line with its name, its description as `#` lines, `# @name` when the name has no spaces, and `# @no-redirect`, `# @timeout` and `# @prompt` when they apply. A request with **No timeout** is written as `# @timeout 0 ms`, and in the curl script and Hurl exports as `--max-time 0` and `max-time: 0`; importing them gives **No timeout** back.
- Basic, Digest and Bearer authentication and API keys are written as headers or query parameters. Other authentication types are noted in a comment.
- Bodies are written with a matching `Content-Type`. Form fields are URL-encoded and multipart file fields read their file with `< ./name`. GraphQL requests are `POST` requests with `X-Request-Type: GraphQL`.
- Dynamic variables are written in REST Client form, for example `{{$randomInt 1 10}}` and `{{$dotenv NAME}}`. A variable filled by an extract rule of a named request in the same file is written as a request variable such as `{{login.response.body.$.token}}`.
- Environments are written to `http-client.env.json`, and secret or secret-named values to `http-client.private.env.json`, empty unless you include credentials. A secret variable whose value is not stored with the collection, as in a folder workspace, is still listed there by name, so importing the files marks it secret again.
- Scripts, assertions, the Vars tab of a request, examples, folder settings, gRPC, MCP and WebSocket requests are not written.
- A request whose body has a line that .http files read as an instruction, such as `< ./file`, `>> output.txt`, `> {% ... %}` or `###`, is left out with a note in the file and a line in the summary, so opening the file in an editor never reads, writes or runs anything the request did not. Attached file names keep only their last part.

Importing the export again gives the same requests, folders, variables and environments, apart from what is listed above. Requests outside any folder come back in a `requests` folder.

### HTML docs options

Choosing **HTML docs** shows three options:

- **Documentation title**, which defaults to `API documentation`.
- **Include example responses**, on by default.
- **Include a Try it panel**, off by default.

What the page contains and how it redacts values is described in [Sharing and documentation](sharing-and-docs.md). From the command line, use `gostman docs`, see [Command line](cli.md).

![A generated documentation page with a sidebar listing requests grouped by folder, a variables section and a sign-in request with its body](../gostman-gui/frontend/src/assets/landing/docs.webp)

## OpenAPI specs

### Designing an API

The **Specs** tab of the sidebar lists the OpenAPI specs you write in Gostman, so a contract can exist before the backend does. The plus button of the list offers three starters: **Strategies API**, a `POST` with a request body schema, `201` and `400` responses and a `GET` by id; **Items API**, a list, create, read and delete set; and **New API**, only the OpenAPI header. **New API spec** in the sidebar **Add** menu and in the command palette creates **Strategies API** at once. A spec opens in its own tab with the code on the left and the documentation on the right:

- The editor reads YAML and JSON. The **YAML** and **JSON** switch converts the text; converting JSON to YAML keeps the order of the keys, and comments in YAML are lost when you convert to JSON.
- Typing suggests the OpenAPI keywords that fit the place you are in, the values of `type`, `format`, `in` and `openapi`, and the components of the spec after `$ref:`. Press `Ctrl+Space` to ask for suggestions.
- The linter runs half a second after you stop typing. A finding puts an icon in the gutter and underlines its line; a YAML or JSON syntax error is marked the same way. The **Problems** panel under the editor lists the findings by severity, as the **Lint** tab does, and selecting one moves the caret to its line.
- The right side is the [spec viewer](#spec-viewer) with the **Operations** and **Models** tabs. It follows what you type. Selecting an operation or a model there moves the editor to its place in the text. The request and response bodies it shows are examples taken from the spec, or built from the schemas when the spec has none. **Send to request tab** opens the operation as a request. The button in the toolbar hides the pane.

**Save** writes the spec. In a workspace folder it is the file `specs/<name>.yaml` or `specs/<name>.json`, named after the spec, so it is committed with the rest of the workspace and edits made in another editor or by `git pull` show up within a few seconds. A `specs` folder that holds requests, made by an earlier version, stays a folder of requests, and specs cannot be saved in that workspace until it is renamed. In app storage and in the browser, specs are kept with the rest of your data. They are not part of a Gostman export.

To start from an existing spec, use the plus button of the **Specs** list: **Import from a file** reads a `.yaml`, `.yml` or `.json` file, and **Import from an address** fetches one. The spec is checked first, so a file that is not an OpenAPI or Swagger spec is refused. The list menu of each spec has **Rename**, **Duplicate** and **Delete**; a deleted spec goes to **Recently deleted** and can be restored from there.

The toolbar hands the open spec to the features described below:

| Button | What it does |
| --- | --- |
| **View docs** | Opens the [spec viewer](#spec-viewer) in a larger window, with the **Lint** tab. |
| **Generate requests** | Creates a collection with a request for each operation, linked to the spec as in [Importing a spec](#importing-a-spec). Once it exists the button reads **Update requests**: it points the link at the text you have now and opens [spec sync](#spec-sync), so you choose which requests to add, change or remove. |
| **Start mock** | Desktop app only. Opens the [mock server](workspaces-and-mock.md#examples-and-the-mock-server-desktop) with the operations of this spec. |
| **Check responses** | Points the contract link of the generated collection at the text you have now and keeps [contract checks](#contract-checks) on. It asks you to generate requests first when there are none. |
| **Compare** | Opens [Comparing specs](#comparing-specs) with this spec as the new version, so you pick the earlier one and read the breaking changes. |

A design-first run goes like this. Write the spec and fix what the **Problems** panel reports. Choose **Generate requests**, then **Start mock** and send the requests at the mock while the client is built. When the backend exists, send the requests to it: every response is checked against the spec. When the spec changes, edit it, choose **Update requests** and read the breaking changes with **Compare**.

The same file works on the command line, in CI and for coding agents, because a spec is an ordinary file:

```bash
gostman lint specs/payments.yaml --fail-on warning
gostman mock --openapi specs/payments.yaml --port 4010
gostman run my-api --contract specs/payments.yaml --coverage
gostman fuzz specs/payments.yaml --base-url http://localhost:8080
gostman diff old/payments.yaml specs/payments.yaml --fail-on breaking
```

See [Command line](cli.md) for the flags of each command.

### Importing a spec

Load a spec from an address, a file or pasted text, then choose **Import**. Each operation becomes a request. A spec loaded from an address or an opened file is linked to the folder that the import creates, so you can sync it later. Sync keeps a record of every operation with the open tabs, which is stored in a space of a few megabytes on the desktop, so a spec with more than 10,000 operations is linked for [response checks](#contract-checks) only: its requests are imported, but the folder menu has no **Check for spec updates** and the spec is not watched. The summary and the **Import complete** message say so. Variables that the spec defines, such as `baseUrl`, become the collection variables of that folder (**Environments**, **Collection variables** under its name), kept in its `folder.yaml` in a folder workspace. A path parameter becomes a `{{name}}` placeholder in the URL with a request variable that holds the example value, so `/users/{id}` is imported as `/users/{{id}}`.

Form bodies (`application/x-www-form-urlencoded` and `multipart/form-data`) become one row per field, in the order of the example. Required fields are on and optional fields are off, so a request sends only what the spec demands until you switch more rows on; a body without a schema keeps every row on. The `encoding` of a field decides how its value is written: the default style `form` repeats the key for each array item (`tags=a&tags=b`) and gives each property of an object its own row, `explode: false` writes one row (`tags=a,b`), `spaceDelimited` and `pipeDelimited` join the items with a space or `|`, and `deepObject` writes `address[city]=Pune`, `expand[]=customer` and `items[0][price]=p1`. A field with only a `contentType` such as `application/json` is written as JSON text, and so are nested values in a multipart body without a style. Swagger 2 form fields follow `required`.

An OpenAPI 3.2 `query` operation becomes a request with the method QUERY, and its request body is read like the body of a POST. In a 2.0, 3.0 or 3.1 document `query` is not an operation, so the key is ignored there. `gostman lint` and `gostman diff` read `query` operations of 3.2 documents the same way, and the OpenAPI viewer lists them.

### Spec viewer

Choose **Browse** in the import summary, or **Browse API spec** in the context menu of a linked folder, to open the **API spec** viewer. It has three tabs:

- **Operations** groups operations by tag, or **No tag** when they have none. **Search operations** matches the method and path, summary, operation id and tags. Selecting an operation shows its summary, description, **Authentication**, **Parameters**, **Request body** and **Responses**, with schemas and examples. Deprecated operations are struck through and badged. **Send to request tab** opens the operation as a new request.
- **Models** lists schemas, with **Search models**. Selecting one shows its fields.
- **Lint** shows linter findings.

### Spec sync

For a folder linked to a spec, the folder menu has **Check for spec updates**. It fetches the spec again and opens **Spec updates**, which shows when the folder was last synced and groups the differences as:

- **New operations**
- **Changed operations**
- **Removed operations**

Each item has a checkbox. Operations you edited in Gostman are marked **edited here** and start unchecked, because checking one replaces your edits to its URL, parameters, path variables, body and authentication. Choose **Apply selected** to add, update and remove the checked requests. When nothing differs, the dialog says **The collection already matches the spec.** A folder without a saved address shows **This collection has no saved spec address.**

Choose **Watch this spec** in the folder menu to be told when the spec changes. For a spec opened from a file, the desktop app checks the file every few seconds; for a spec loaded from an address, it checks when the window gets focus, at most every 10 minutes, and the web app does the same. When the spec differs from the last sync and the operations differ from your requests, a notice offers **Review**, which opens **Spec updates**. Nothing is applied until you choose **Apply selected**, so requests you edited are protected as described above. **Stop watching this spec** turns it off.

### Contract checks

Every HTTP response to a request in a linked folder, or in one of its subfolders, is checked against the spec. The checks appear under **Contract** in the Checks tab of the response, count in its total, and fail a request in the runner like any other check:

- **Status 200 is documented for GET /pets/{id}**: the spec lists this status for the operation, as the exact code, a range such as `2XX`, or `default`. When it does not, the message lists the documented statuses and the other checks are skipped.
- **Content type application/json is documented**: the response's content type is one the spec lists for that status. `application/*` and `*/*` in the spec match too. This is checked only when the spec documents a body for the status.
- **Body matches the documented schema**: the JSON body matches the response schema, with each problem listed by its place in the body; see [JSON Schema checks](scripting-and-settings.md#json-schema-checks). This is checked only for JSON content types with a schema. As OpenAPI defines for responses, a required property marked `writeOnly` may be missing, and a `oneOf` or `anyOf` with a `discriminator` is checked only against the shape that the discriminator property names.

A request created from the spec is checked against its own operation. Other requests are matched by method and path: the path's last segments must fit the operation's template, such as `/pets/{id}`, and a path that starts with the base path of one of the spec's servers is preferred. When no operation matches, a note in the Checks tab says so and nothing is checked. Schemas may use `$ref` to the spec's components and to other files the spec refers to.

A folder that did not come from a spec, such as a collection imported from Postman, Bruno or Insomnia, can be checked too: choose **Check responses against a spec…** in its menu and enter the address of the spec, or a file path in the desktop app. Its requests are matched by method and path, and the folder menu then has **Browse API spec** and the switch below, but no **Check for spec updates**.

The spec is read again after each sync and once per app session. When it cannot be read, a note in the Checks tab says why. To switch the checks off for a folder, choose **Stop checking responses against the spec** in its menu; **Check responses against the spec** switches them back on.

`gostman run --contract spec.yaml` runs the same checks on the command line; see [Command line](cli.md).

### Coverage of the spec

After a run in the Runner that sent requests of a linked folder, an **OpenAPI coverage** section at the top of the results shows how many of the spec's operations and documented responses the run exercised, with the operations that were not called and the statuses that never came back. The same section is in the downloaded HTML report. `gostman run --contract spec.yaml --coverage --min-coverage 80` prints it on the command line and fails the run below the threshold; see [OpenAPI coverage](cli.md#openapi-coverage).

### Comparing specs

**Compare API specs** in the command palette opens a dialog with an old and a new spec, each an address, or on the desktop a file path, or a file you choose. It lists the breaking, non-breaking and informational changes, the same list `gostman diff` prints; see [Comparing two OpenAPI specs](cli.md#comparing-two-openapi-specs) for what counts as breaking. In the Spec updates dialog, **Compare with older spec** opens it with the linked spec as the new one, so you can choose the previous version and read the breaking changes before you apply the update.

### Linter

The **Lint** tab checks the spec and lists findings in three severities: errors, warnings and info. The buttons at the top show the count for each severity and toggle whether it is listed. A finding shows its message, the rule and the operation or path. Selecting a finding that belongs to an operation opens that operation in the **Operations** tab. A clean spec shows **No problems found.**

The **OpenAPI linter** command in the command palette, and **Spec lint** in the Tools menu, open the viewer on the Lint tab. They lint the spec in the active API spec tab; with no spec tab active, they lint the most recently synced linked spec. If there is neither, they tell you to open or import a spec first.

On the command line, `gostman lint` runs the same kind of check with report formats, a failure threshold and a rules file. See [Linting an OpenAPI spec](cli.md#linting-an-openapi-spec).

## Open in Gostman links

A link can ask Gostman to download a published collection or spec and import it. The link builder is in the Share tab, in a section titled **Open in Gostman link**.

1. Paste the public address of the file into **Public address of the collection**. It can be a Postman collection, OpenAPI file, Insomnia, HAR or Gostman export.
2. Copy one of the three results: **Web app link**, **README badge (Markdown)** or **Desktop app link**.

The builder refuses addresses that are not valid web addresses, are longer than 2,048 characters, contain a user name or password, or do not use `https`.

When someone opens the link, the **Open from a link** dialog shows the source host and address and a warning to continue only if they trust the sender. Nothing is downloaded until they choose **Download**, and nothing is imported until they choose **Import**. After the download, the dialog shows the detected format, the counts, how many items carry scripts, OAuth 2.0 settings, local MCP commands or file reads, and the files it would read. Those items are asked about before import, and imported folders stay restricted until you trust them. The link formats, size limits and restrictions are in [Sharing and documentation](sharing-and-docs.md).

### Free tools on gostman.com

[gostman.com/tools](https://gostman.com/tools) has free tools that need no account and end in an **Open in Gostman** button:

- **curl to code**: a curl command to Python, JavaScript, Node.js, Go, Java, Kotlin, C#, PHP, Ruby, Swift, Rust, Dart, PowerShell, HTTPie or wget, using the same code generator as **Generate code** in the app.
- **HAR viewer, sanitizer and converters**: read a HAR file, redact cookies, tokens and other secrets before you share it, turn its entries into curl commands or a Postman collection.
- **HTTP header inspector and Set-Cookie parser**: what each header means, which security headers are missing, and what each cookie attribute does.
- **JWT decoder**: the header, the claims with their times, and signature checks.
- **OpenAPI viewer**: the operations of an OpenAPI 3 or Swagger 2.0 file with their parameters and schemas.

**Open in Gostman** puts the result in an encrypted share link (see [Share links](#share-links)) and opens the web app, which shows what it would import and waits for you. When the result is too large for a link, it is downloaded as a Gostman export file that you can import instead. Each tool page says where its data goes: the HAR, header, cookie and JWT tools read your input in the browser, while the curl converter, **Check a URL**, converting a pasted OpenAPI file for **Open in Gostman** and loading a spec address that refuses browser requests use the same stateless engine function as the web app, which stores nothing.

