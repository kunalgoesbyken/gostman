# Changelog

All notable changes to Gostman are listed here, following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Earlier versions are on [GitHub Releases](https://github.com/kunalgoesbyken/gostman/releases).

## [Unreleased]

### Added

- `gostman import -` reads the collection, spec or curl command from standard input, so a download or a paste can go straight into a workspace: `curl -s https://example.com/openapi.json | gostman import - --out api`. In a terminal it stops and asks for piped input, and Hurl piped without `--format hurl` warns that it looks like Hurl. ([#166](https://github.com/kunalgoesbyken/gostman/issues/166))
- The text report of `gostman run` now honours `FORCE_COLOR=1`, so it stays coloured in CI logs where the output is a pipe; `NO_COLOR` still turns colour off. ([#181](https://github.com/kunalgoesbyken/gostman/issues/181))
- `gostman-mcp.mcpb`, one file that adds the Gostman MCP server to apps that install MCP bundles. It asks for your workspace folder and works on macOS, Windows and Linux (Intel and AMD).
- run, scan, negative, docs and load --request use the current folder when no path is given and it is a workspace.
- gostman and gostman help list every command in one line each.
- Flags that take a time accept a bare number or a duration such as 500ms, 10s or 2m, each keeping its own default unit.
- --workspace works on every command that takes a workspace, --out and --output are the same flag, and --json is --reporter json.
- gostman init mentions gostman tui, and gostman mock says how to get an example for a route that has none.
- Every command takes --color auto|always|never and --no-color, which win over FORCE_COLOR and NO_COLOR.
- gostman send --fail exits 1 when the server answers 400 or higher, or a gRPC call does not end with OK.
- --latency accepts durations such as 500ms or 1s, and --allow-secret-managers is another name for --secrets.
- The terminal app accepts --oauth-token-env, --oauth-refresh-token-env, --keep-responses, --data, --iterations, --row, --row-label, --bail, --retry, --delay, --tags and --exclude-tags, with the same meaning as for gostman run.
- New (n), rename (r) and delete (x) for requests in the terminal app, so an empty workspace can be filled from the terminal.
- The terminal app marks a response that came from another environment than the current one.
- Deleting a folder that holds anything now asks which you want: delete the folder with everything inside it, or delete only the folder and move its contents up. The question says how many requests and subfolders each choice affects.
- The same choice appears when you delete several selected items that include folders, and when you press Delete on a folder.
- In the web app, searching the command palette for a desktop-only feature such as the mock server now shows one "Desktop app features" result that opens the Explore gallery with your search filled in.

### Fixed

- The GitHub Action works on Windows runners. It stopped with "does not match SHA256SUMS" although the download was fine, and it needed `unzip`, which they do not have.
- A small, specially crafted JSON answer from a server could make Gostman use gigabytes of memory while reading it. Releases are now built with a Go version that does not have this problem ([CVE-2026-97050](https://pkg.go.dev/vuln/GO-2026-7038)).
- Exporting without secrets no longer writes the values of collection, folder and environment variables you marked as secret, and the export warning now lists them.
- The .http export now keeps collection variables with credential-looking names when you export with secrets included.
- Importing a collection with a very long test title no longer freezes for tens of seconds; large test scripts are now kept as written and reported.
- A script translation that runs out of time now stops instead of running on in the background.
- Opening a gRPC tab for a proto or server with heavily nested messages no longer builds a huge example request that can freeze the app.
- A Connect response cut off by the response size limit now keeps the messages already received and is marked as truncated, instead of failing with an incomplete message error.
- The hosted web app no longer fails with a platform error on a very large response: the reply is cut to fit and shows the existing truncated notice.
- Responses in Shift_JIS, windows-1252, GBK and other declared character sets now show as text instead of a base64 blob, and saving one keeps its original bytes.
- A pasted or imported curl command now names the options it cannot carry over (-k, --resolve, --connect-to, certificate options, -T, --max-redirs).
- A load test with both a request count and a rate cap now ends after its last request instead of taking about twice as long.
- Load test latency percentiles now count requests that timed out, so a latency limit fails when many requests time out, and the bytes received count the whole response body.
- Copy as curl now includes -k when certificate checking is off for the request.
- An OAuth token whose expires_in is very large is no longer treated as already expired.
- The API key header is no longer sent to another site after a redirect, whatever the header is called.
- Testing a proxy from the hosted app no longer connects through the server's own proxy.
- JWT ES256, ES384 and ES512 now report a key whose curve does not match the algorithm.
- AWS Signature V4 now signs a repeated x-amz header the way it is sent.
- Cancelling a request that is waiting on a Kerberos server now stops it at once.
- A JSON body with a comment and old Mac (carriage return only) line endings is no longer cut short.
- Comparing two API specs now follows references to other files and addresses, so a change inside a linked schema, path or parameter file is reported instead of silently missing.
- Spec comparison now reports changes inside oneOf and anyOf members (ignoring their order), extra property rules, exclusive limits, formats, security scopes and security scheme settings.
- Comparing two big specs no longer wastes its work on parts that did not change, so large specs such as Stripe or Kubernetes no longer come back marked incomplete when nothing changed.
- Whole numbers in JSON and YAML specs now compare and appear in generated examples the same way, including numbers above 2^53.
- A spec opened from a public address can no longer make Gostman fetch private or local addresses through its references. Specs opened from a local address, a file or pasted text work as before.
- Swagger 2 and OpenAPI 3.1 files written as `swagger: 2.0` or `openapi: 3.1` without quotes now open, 3.1 references keep their sibling keywords, generated examples respect exclusive limits, and Swagger 2 content types fall back the same way everywhere.
- gostman negative now sends the altered requests of an imported collection, and says why a request was not sent: an undefined variable, a host that needs --allow-host, or the connection error.
- gostman mock fills collection variables into request URLs, so a base URL that points at a WebSocket or another protocol is no longer served as plain HTTP.
- gostman mcp --env-file values are treated as secret and are not sent to hosts that were not allowed, the same as --var-from-env.
- An MCP server can no longer plant a {{variable}} such as {{password}} in the example arguments Gostman builds from its tool schema.
- Terminal output of scan, mock, import, export, capture, flow, history, hosts and monitor lines strips control characters that came from a collection or a server.
- --secrets and --secrets-env-file work together in either order.
- MCP clients that connect over HTTP without a session id no longer share a scope and can no longer cancel each other's calls.
- Gostman refuses an MCP server that answers with a protocol version it does not speak.
- Arguments of a stdio: MCP command are split before variables are filled in, so a value with spaces stays one argument.
- gostman capture --har writes the file readable by you only.
- gostman export --format bruno always writes a folder, and an unknown or missing --format lists every format, postman included.
- gostman send <url> without a method, and gostman import with a file that does not exist, now say what to do.
- gostman run --every no longer prints a stray network conditions line, and the monitor summary counts checks as passed/total like the run report.
- Settings that a newer Gostman wrote inside a request's auth, proxy, network conditions or options are no longer deleted when an older one edits that request.
- Saving a request, folder or environment from the app no longer puts back old values over changes another program made to other fields of the same file, such as a git pull or an editor.
- A workspace created in a folder that already has a .gitignore now gets the rules that keep .env files and run history out of Git, and gostman init adds them to older workspaces; your own lines are left as they are.
- A .env value in quotes that runs over several lines, such as a private key, is now read as one variable instead of being cut and turned into extra variables.
- Tags that differ only in the capital sharp s are now compared the same way in the app and on the command line.
- A request or environment file that cannot be read, for example one with Git conflict markers in it, is no longer overwritten by a save: the save says which file to fix.
- gostman init adds the merge rule for the list of agent-made requests to an existing .gitattributes too.
- A HAR file from capture now hides every header and query value that Gostman treats as a secret (an API key header, a token in the address), not only Authorization and cookies. Saved capture requests leave out the same headers and say which ones.
- Scan for secrets and `gostman scan --fail-on` now check the description, notes, extract rules, checks and Socket.IO auth of a request, the description, notes and checks of a folder or collection, proxy addresses with a password, and flow variables. Before, a token typed there was shown to agents as hidden but never reported.
- The desktop app tells you when kept responses cannot be written to its archive, instead of silently collecting nothing.
- The VS Code response panel shows JSON exactly as the server sent it: large integers, numbers such as 1.10, key order and repeated keys are no longer changed, and very deep or large bodies no longer fail to show.
- Git in a folder you have not trusted no longer runs commands that the repository defines for itself: filters, hooks, signature checks, sub-repositories or settings pulled in from other config files.
- Git in an untrusted folder no longer fails on a repository whose filter is marked required, and it says so when it cannot check the folder's settings instead of running anyway.
- Open pull request no longer crashes on a remote address such as github.com:org/repo@v2.git.
- Updates are now installed only when Gostman really closes. Cancelling the quit (for example to keep unsaved work) no longer changes any file or leaves the update half done.
- Updates now work when the install path or user name contains an apostrophe, including the curly one.
- A downloaded update is checked against its signed checksums again when Gostman starts and right before it is installed, and the installer file that runs is the one that was checked. An update downloaded by an older version is downloaded again once.
- A failed update of the command line no longer leaves a half-updated install, and updating no longer deletes an unrelated file named like the app with an .old ending.
- Delete all data now removes everything in the app data folder except your window settings, including backups, agent hosts and monitor runs, and never follows a link out of the folder.
- One damaged entry in history, cookies or other saved lists no longer empties the whole list, and a damaged copy is kept aside instead of being overwritten by the next one.
- A damaged workspaces list is set aside with a notice instead of failing every time.
- Monitor results can no longer be written outside the monitor folder, and only for workspaces you opened.
- A keychain error while clearing an expired secret no longer makes Gostman forget it still has to be deleted, and saving a connection works even when the secrets file is damaged.
- Saving a network or connection setting no longer freezes other network calls while a slow disk, share or keychain answers.
- OpenAPI, diff and lint no longer read local files by path while an untrusted folder is open; files you pick yourself still work.
- Saving an exported file now writes it in one step, so a crash cannot leave a half-written file.
- Messages about a folder or saved data that could not be opened at start are no longer lost before you see them.
- Delete all data also removes your monitors.
- A link that imports a file uses the certificate authorities you added in Gostman.
- A check or error raised in a timer, an interval or an unawaited promise after a script ends now fails the request instead of passing. A script now waits for its timers, so an interval that is never cleared stops at the script time limit.
- A variable set to null in a folder or environment no longer hides the value from the collection; the CLI now treats it the same as the app.
- An extracted value from an earlier iteration is cleared when a later iteration does not find it, in the CLI, desktop and web app alike.
- gostman run --only now fails and names the missing request when one of several names does not match, instead of running the rest and exiting 0.
- Sign-in token freshness now respects the setting that sends the ID token.
- gostman run --update-snapshots is refused with several iterations or data rows, where only the last response would have been saved.
- The JUnit report from the app now has the same layout as the one from the CLI.
- Reloading a folder or copying as curl in the terminal UI no longer races with a send running in the background.
- A release is now published only after every file it should hold is uploaded, so a failed build can no longer leave a half-finished release that the installers and the desktop updater already see as the latest one.
- The Homebrew tap and Scoop bucket update now takes every hash from the signed checksum file and stops when one is missing, instead of writing the hash of an empty download. The Linux arm64 Homebrew hash is now updated as well.
- `gostman init --ci` and the CI recipes in the docs now install the command line with the verifying install script, pinned to the version that wrote the file, instead of an unchecked download.
- The macOS app now states macOS 12 as its minimum version, so older systems show the system's own message instead of a crash at launch.
- Switching workspace now stops collection runs, flow runs, load tests, negative test runs, monitor runs, WebSocket and gRPC streams of the old workspace first, so nothing is sent or saved against the new one.
- Switching workspace now saves every pending edit (globals, collection variables, collection settings, mock and capture rules, open tabs) and stays in the old workspace with the error if a save fails.
- A monitor that needs a value typed in (a prompt variable) now fails that check with a clear reason instead of opening a dialog nobody sees and stalling every other monitor.
- A monitor run that cannot be saved or started now tells you, and run ids of the collection runner no longer collide with monitor runs.
- Git actions that rewrite files now save pending edits and hold autosave before they start.
- No more false "changed on disk" banner on flow and spec tabs with unsaved changes after a restart or a workspace round trip.
- Settings that cannot be stored because the browser storage is full now show a warning, unreadable open-tab data is kept under a .damaged copy, open-tab drafts are written at most 5 seconds late, workspaces with unsaved edits are no longer dropped from the session list, and changes from another tab are no longer skipped silently.
- Reloading the current workspace no longer leaves monitors stopped.
- Answering "Send to production?" after the workspace changed underneath no longer sends anything. Deleting all data in the desktop app also removes the kept copy of unreadable tab drafts.
- Secrets split over several lines in base64 text, or written with the escaped line-separator characters, are now hidden from AI prompts, the sent request view, monitor results and HAR files in the web app.
- Sharing with only variable names now also leaves out the values of folder variables.
- AI prompts now hide every value nested inside a sensitive field, not only the top level.
- AI consent and the skip-preview choice now apply only to the host you agreed to; changing the AI address asks again.
- Exports from the app and from the command line now use the same placeholder names and the same layout for hidden secrets.
- The credential check now flags known token formats even when they contain a word such as example or test.
- Exports now name everything they leave out: gRPC, WebSocket and MCP requests, file bodies, saved examples, sign-in types and header names a format cannot hold, grouped with a count.
- HAR export now writes bearer, basic and API key sign-in, with secrets as placeholders unless you include secrets.
- OpenAPI export keeps a second request on the same method and path as another example of the operation, or names it as left out.
- Bruno export writes request timeout and redirect settings and multipart content types, and no longer writes gRPC and WebSocket requests as broken POST and GET files.
- A .http export no longer crashes when an environment has an empty variables value.
- A Bruno file with several method blocks always uses the first and says so; an unreadable auth type on a Bruno or OpenCollection folder is now reported.
- A backup that had TLS verification turned off now says that it was kept on.
- Importing very many or very large proto files, Insomnia protos, WSDL operations or scripts is bounded in size and time, with a message when a limit is reached.
- Text you typed or pasted in Import and share is kept when you look at another tab of the dialog and come back.
- Revealing a request in the collection tree no longer leaves the tree search box unusable later.
- Flow step variables keep a row and its value while you retype the name, accept a value typed before the name, and mark two rows with the same name instead of merging them.
- Pressing Enter to confirm an input method candidate no longer runs the highlighted command, adds a tag or steps the search in Safari and the macOS app.
- Deleting a variable in the environment table no longer shows another secret in clear text.
- The HTML preview now says it loads images from https addresses only, which is what Load remote images does.
- Copy buttons in the API tools, the message log, theme sharing, tab menu and docs pages use the same clipboard fallback and report a failure.
- A crash caught by an error screen is now written to the console with the component trace.
- The desktop build no longer waits for a GitHub request to read the star count.
- Reveal in tree opens the Collections view first, so it also works from Tabs, Search or History.
- Pasting a curl command now tells you which options were not imported, and handles several commands, comments and blank lines the same way in the web app and the desktop app.
- Repeated Cookie headers are joined with a semicolon in code snippets, and OkHttp snippets keep every repeated header.
- HTTPie snippets no longer write form field names that HTTPie would read as syntax.
- Big whole numbers such as 9007199254740993 keep their exact value when encoded as MessagePack or CBOR, and numbers that do not fit in 64 bits are refused.
- Decoded MessagePack and CBOR maps keep every entry, including duplicate and non-text keys.
- Importing a YAML Gostman export works, and a damaged Excel file now reports a clear error.
- Variable values with a byte order mark or a lone surrogate preview the same way they send, and the too-large message states the real size limit.
- A question written with a space, such as {{? name}}, uses the answer you type.
- Text with very many opening braces no longer slows down the editor.
- Commit messages, branch names, stash names, remote addresses and certificate passphrases stay in their field when the action fails.
- Negative tests ask you to confirm the hosts again when the active environment changed before the run starts.
- Open in Gostman in the curl converter no longer opens the previous command after the new one failed to parse.
- The header checker no longer lets you type into the box while a URL check is running.
- GraphQL Prettify works on queries with unquoted variable placeholders, keeps the placeholders and points at the right place when the query has a mistake. Prettify and the query builder ask before they remove comments.
- The gRPC method list, proto files and Reload stay locked while a stream is open, and the live stream controls stay visible.
- The list of secret connections no longer shows an older answer after a newer one.
- The capture window saves, compares and exports only the exchanges you can see.
- Number fields keep what you type until you leave the field, and a number above the limit becomes the limit.
- The AI change preview marks duplicated and reordered lines.
- The git panel always shows the file or version you clicked last, even when an earlier one loads more slowly, and the history of one file stays filtered after a refresh.
- When one list in a response cannot be shown as a table, you can still switch to another list.
- Export notes now say a variable was left empty because it is marked secret or looks like a credential, not only the second reason.
- Texts that were wrong or gave no next step are corrected: raw socket requests also work from the command line, history is limited in size, the update check is named in the privacy note, and many errors now say what to do next.
- The deleted-items toast, errors and buttons all call the place Recently deleted, and the runner label says Network simulation.
- The comparison pages with Postman, Bruno and Insomnia are written in plain, varied sentences.
- Command line errors now point at the help of the command you ran instead of the whole help, and gostman help with a name that is not a command exits with status 2.
- gostman init now says how to add requests without the desktop app, and the flow list, scan, serve and history help use the same words as the rest of the product.
- When no request matches --only or --tags, the error lists the requests that exist, and pointing a command at a missing or ordinary folder says which it is and how to set one up.
- --secrets=false turns secret managers off again when an earlier flag turned them on.
- The HAR and Hurl exports now write Basic sign-in in a form other tools accept (Base64 in HAR, a [BasicAuth] section in Hurl), and name Digest sign-in in the summary instead of writing a header that cannot work.
- Hurl exports no longer break on values with #, a backslash, a line break, a tab or a space at either end, or on user names such as user+tag@example.com or john doe. The values are written with Hurl's escapes and read back the same, and a body that is only {{payload}} is no longer lost on import.
- Exports write request methods in upper case and carry methods such as PURGE, QUERY and M-SEARCH; a method a format cannot write is named in the summary instead of silently becoming GET. Imports read methods such as M-SEARCH and VERSION-CONTROL, and name a method they could not keep.
- The Bruno export keeps QUERY, PURGE, PROPFIND and other methods Bruno has no block for, instead of turning them into POST. Bruno 2.11 or later reads them.
- An export without secrets now also hides the user name of a Basic, Digest or NTLM sign-in when it is the key itself (empty password, or a name that starts like sk_live_ or ghp_), in every format including the Postman export in the app.
- When a request has its own Authorization header and a sign-in, the HAR, .http, Hurl and curl exports write only the sign-in header, as Gostman sends it.
- The .http export names a request in the summary when a body line made it read as an instruction, and the Hurl export names left-out bodies, checks and extract rules the same way; empty check rows are skipped instead of being named.
- gRPC requests that share .proto files no longer lose them to the import size limit after a few requests; the shared files count once.
- An import that runs out of script time now says so, and an exported script over 64 KB is reported as too large instead of unreadable.
- The HAR export and saving a capture as requests in the web app now hide every header named like a secret, such as X-Api-Key, as the desktop app already did.
- A captured request no longer saves its Idempotency-Key header, so replaying it does not return the first answer; an echoed Idempotency-Key stays in the captured example and mock rule.
- The desktop app accepts a release signed with any key listed in the release key file, so the signing key can be rotated.
- Opening a gostman:// link in the desktop app now uses the proxy from your network settings, never sends a client certificate, and refuses private, numeric and local names such as printer, nas.lan or router.home.arpa; the remote references of the spec it delivers follow the same rule.
- A spec opened from an internal name such as spec.corp.internal can load its own relative references through your proxy again.
- A keychain prompt that waits for you no longer freezes the parts of the secrets store that do not use the keychain.
- The OpenAPI diff now notices changes to keywords written next to a $ref in OpenAPI 3.1 documents, and no longer hides changes to a property, items, multipleOf, pattern, format or type that is defined by more than one allOf member.
- gostman scan no longer flags headers such as Sort_Key as secrets.
- A duplicated environment gets its name in your language.
- Clearing an environment's name brings the old name back when you leave the field.
- Values a request extracted (such as a login token) are no longer lost when you save another request in the terminal app.
- The help and quit keys stay visible in the footer of a narrow terminal, and the help screen, error text and empty-workspace text wrap instead of being cut.
- The Git tab of the terminal app says at once that Git is read-only, instead of opening a commit prompt or a discard question it will refuse.
- The terminal app no longer freezes while secret manager values are read after you switch environment; the lookup runs in the background, esc cancels it and ctrl+c quits at once.
- Saving a request in the terminal app only writes the fields you changed, so a body edit no longer puts back an older method or URL.
- The terminal app asks for the value of a {{?name}} placeholder before it sends, instead of sending the placeholder as written.
- The folder run in the terminal app now uses the same runner as gostman run, so data files, iterations, bail, retry and scripts that choose the next request work.
- The response filter in the terminal app takes the same JSONPath as send --select, such as $.data[0].id.
- ctrl+c and esc in the terminal app ask before they drop unsaved request edits.
- The terminal app no longer stalls while it filters a large JSON body: the filter runs on its own script engine, so keys, reloads and runs are not held up, and clearing the filter or showing another response stops it.
- Redirect lines in the Summary tab of the terminal app no longer show a value you typed for a {{?name}} prompt of a secret-looking name.
- esc cancels a request that is being sent, or an environment switch, while the Git tab of the terminal app is open.
- V in the terminal app keeps values masked for any variable marked secret in the workspace, not only secret manager references and secret-looking names.
- Warnings about kept responses are no longer lost when the terminal app closes, and no longer print over the screen when many arrive at once.
- After you add or rename a request in the terminal app and the reload fails, the cursor no longer jumps to that request on a later, unrelated reload.
- send --select, and the select option of the agent tools, accept a path that starts with . or [ (such as .items[0].id), the same as the terminal app.
- Reading variables no longer waits for a script that is extracting values from a response.
- Tools > Flows now opens the Flows list instead of adding a sample flow to your collection.
- Desktop-only tools opened from the Tools menu or the palette now show a small window titled with the tool name, and the palette tags tools that need the desktop app or the command line.
- The header button now reads Import / Export, the dialog subtitle and Learn more link follow the tab you are on, and every import entry uses the same icon.
- Export collection is now in a collection's right-click menu and opens the Export tab with that collection chosen; the Export summary names the collection and counts what is in it the same way the import summary does.
- The import summary now names the kinds of settings it found, such as headers and sign-in settings, instead of just saying settings.
- The Import tab no longer has a separate address row. Paste a web address into the box, or open the Options section to pick a format.
- Importing a file with notes now shows a toast with Details instead of a blocking dialog, and every import can be undone from the toast or with Undo.
- Recently deleted can now be opened from the sidebar + menu and from Preferences > Data.
- Reset to defaults in Preferences now asks first and says what it resets and what it keeps.
- Preferences > Requests is grouped into Sending, Saving, History and Notes, and the byte sizes in its hints no longer show trailing zeros.
- Preferences > Theme folds the custom and method colours, Preferences > AI lists the provider settings before the consent boxes, and Updates uses plain checkboxes with a hint under each.
- Spec lint now checks the API spec open in your tab instead of saying there is no spec.
- The Negative tests, Monitors and other tool windows no longer repeat their description in the empty state.
- The This browser menu in the web app now explains that clearing site data deletes your collection and offers Back up to a file and Get the desktop app.
- The Environments dialog shows In use as a status instead of a button, and says what Use this environment does.
- The folder right-click menu is shorter: Rename and Duplicate are at the top, the rarely used entries are under More, and Delete is always last.
- The Mock server port field shows auto when it is empty, and long collection names are no longer cut off in the Collection settings title.
- A web address pasted into the Import box works again without https://, such as example.com/openapi.json or localhost:8080/openapi.json, also when you picked a format first.
- The preview of a share link now lists nested folders as folders, not as collections.
- Undo of a spec import now also removes the link to the spec, and the toast after Undo has a Redo button that puts everything back.
- Undoing an import keeps the change-tracking of requests you kept, and closes the tabs of removed requests you had not edited.
- An import that comes with warnings can be undone too, and a fast double click on Undo no longer undoes two steps.
- Tools > Flows, and every other tool that opens a sidebar tab, shows that tab again when you had hidden it in Preferences.
- Try it on Flows in Explore features and What's new adds the sample flow, as the docs say.
- Choosing Detect automatically no longer closes the Options section of the Import tab.
- The Reset to defaults question now lists everything it resets.
- After Use this environment, keyboard focus stays on the In use status.
- Export collection is also in the menu of top-level folders in a folder workspace.
- An address on your own computer pasted into the Import box without http://, such as localhost:8080/openapi.json, is read over http, the same as in the request bar.
- A short message in the corner no longer covers the Next button of the tour.
- Unsaved tabs now show the name the request gets when you save it, for example GET /users, instead of all being called New request. A tab you renamed keeps its name.
- The GraphQL query box no longer looks filled when it is empty. It shows a hint and a Use example button.
- Switching the protocol now stops a send that is still running and clears the old response.
- Cancelling a request shows a plain Request cancelled message with Try again, instead of a red error.
- In the web app, TCP, UDP and NATS are marked (desktop) in the protocol list.
- Commands such as Themes and colours, Languages, Backups and Vim keys open Preferences on the right section.
- Messages like was saved no longer cover the quick tour, and the Get started button hides while the tour shows.
- HTML preview: relative image paths, and images behind a base address, load from the right place after you choose Load remote images.
- A crash in the sidebar, tab bar or a dialog now shows a small message with Try again and keeps the rest of the app and your unsaved edits.
- Search in the sidebar (Ctrl+Shift+F) always goes to the sidebar search box.
- HTML preview: after Load remote images, images in CSS, srcset, background attributes, SVG and video posters also load from the page's address, never from Gostman itself.
- The tab shows the method once, and the heading above the address bar shows the name the tab has until you type your own.
- A cancelled request that was stopped for a reason, such as a declined prompt, now shows that reason.
- The protocol list is locked while a live gRPC stream is open, and a kept response no longer comes back under another protocol.
- A dialog that crashes now has a Close button, and a crashed sidebar keeps its width and goes away when you close the sidebar.
- A web address with a query such as ?next=/home no longer leaks the query into the tab name.
- Lists such as the protocol and method list open on the first click when a long address is in the address bar. Before, the first click could do nothing.
- `gostman init --ci` puts the workspace folder in quotes in the pipeline file it writes, so a folder name with a space works. (#178)
- A HAR file saved from capture lists the cookies of each call by name, with their values hidden. (#192)
- Undo and Recently deleted bring back a folder you deleted with its contents as the whole tree: every subfolder, request, folder setting, environment, spec link and chosen environment, in the same order.
- Deleting a folder no longer leaves its environments, spec link or environment choice behind.
- Giving a collection its first environment of its own no longer changes which environment that collection's requests use.
- If deleting a folder fails halfway, the requests are written back instead of being left half deleted.
- The web app no longer shows a No timeout option that the hosted relay ignores.
- Discarding a changed submodule or nested repository now shows an error saying the change is still there, in the desktop app as in the terminal app. Before, the desktop reported success and the change stayed in the list.
- In scripts, `_.isEqual` no longer calls two different dates, regular expressions, Maps, Sets, typed arrays or errors equal.
- A curl command that starts with a quoted word, such as `FOO="a b" curl https://example.com` or `"curl" https://example.com`, is now recognised when you paste it into the URL bar, as the command line already did.
- In the browser, a short secret of non-English letters or an emoji, such as a two-letter Cyrillic password, is now masked in AI prompts, monitor records and sanitized HAR files. It was counted in letters where the desktop app counts bytes, so it slipped through.
- Encoding a large text as Base64 is much faster in command line and flow runs. A 400 KB text in a script took over a minute, and a 1.3 MB text in a flow failed. Both now finish in seconds.
- Collection variables marked secret are now left out of Bruno, OpenAPI, HAR, curl, `.http` and Hurl exports when Include credentials is off.
- Export no longer shows or copies the previous result while a new one is being built. A Postman export without credentials now shows an error if they could not be removed, instead of exporting.
- Compare specs now loads a spec file again when you choose the same file twice.
- Comparing two large texts, such as a 5,000-line response or Git file, now marks only the lines that really changed instead of nearly every line.
- Hashing in scripts is much faster in `gostman run`, flows and MCP: SHA-512 about 8 times, MD5 3 times and SHA-1 2 times, so signing a large body no longer runs into the script time limit.
- JSONPath in checks, Extract rules and the response filter: several quoted names (`$['a','b']`), a name with a comma (`$['a,b']`), a reversed slice (`$[::-1]`) and a lone `@` in a filter now return their matches.
- A JSONPath filter can no longer change built-in objects in the script engine (a security fix in jsonpath-plus).
- A variable, header or mock setting named `<<` is now saved in quotes, so it loads again and no longer makes a flow fail to save or a mock config fail to load.
- Text that starts with a blank line, in a mock rule, a flow or an extra field you wrote in a file, no longer loses that blank line when Gostman saves the file.
- Scripts that use `require("lodash")` or `_` now get the whole of lodash 4, so `_.mapValues`, `_.flatMap`, `_.defaults`, `_.debounce` and the rest work instead of failing with "is not a function".
- The Get started button in the header no longer spills over its border in windows narrower than 1280 pixels.

### Changed

- The install scripts and the GitHub Action stop when the signed list of checksums is for another version than the one they install. Releases before 1.36.0 do not name their version and still install when you ask for one by number.
- --allow-files also lets a request attach a file from the workspace folder, and the new --allow-sockets lets run, send, load and tui use raw TCP, UDP and NATS requests. Both stay off by default.
- In an untrusted folder, the Git panel no longer looks inside submodules for changes. It still shows when a submodule points at a different commit.
- The web backend moved out of the `api/` folder into `webapi/`; `api/` holds only the Vercel functions. Behaviour is unchanged.
- On a terminal, the summary that gostman send prints to standard error no longer includes internal message codes. Redirected output and --json are unchanged.
- Idempotency-Key, Access-Control-Allow-Credentials and sort_key headers are no longer hidden in the request timeline, the mock log, the AI context and exports, because they are not secrets.
- The response tab called Info in the terminal app is now called Summary, like in the app.
- The response filter in the terminal app does not filter a body over 2 MB; it says so, and send --select still works on it.
- Requests created in the terminal app get a UUID as id, the same as requests made in the desktop app and by import.
- The format list in the Import tab says Gostman backup, as the Export tab does, and the docs name the header button Import / Export.
- The import summary names every kind of settings it finds, including proxy, conditions, script timeout and gRPC settings.
- A curl command you paste or import now follows redirects only when it has -L, --location, --location-trusted or --follow, as curl does. Without one of them you see the 3xx answer, and a short note says where to turn Follow redirects on. --no-location and --max-redirs 0 keep redirects off.
- A new or duplicated environment is selected for editing but no longer becomes the one in use. Choose Use this environment to switch. The first environment, when nothing was in use before, is used at once.
- Restoring an environment from Recently deleted puts it back in use only if it was in use when you deleted it.
- The reset button in Preferences now resets only the section you have open, and its label and question name that section. Sections with nothing to reset have no button.
- The web app no longer lists things that only work in the desktop app in the Tools menu, the command palette, the protocol list, the Environments window, the status bar and the auth type list. The Explore gallery still shows them with a Desktop app label.
- Git has its own heading in the Tools menu.
- In scripts, `_.uniq`, `_.includes`, `_.difference`, `_.intersection` and `_.union` compare objects by identity, as lodash does. Before, two equal objects counted as the same.

## [1.36.0] - 2026-12-26

The desktop app no longer closes when you pick a file, Postman files run without importing them, and variables can have default values.

### Highlights

- **Run it as it is.** `gostman run collection.json` takes a Postman collection, an Insomnia export or a `.http` or `.hurl` file, with nothing written to disk.
- **Default values.** `{{port:-3000}}` sends `3000` when `port` is not defined, in the app, the command line, the MCP server and the mock server.
- **OAuth 2.0 extras.** Send an `audience`, a resource or any other parameter that Auth0, Okta or Keycloak asks for. They come across from Postman, Insomnia and Bruno too.
- **Postman's new folders.** Import the folder of YAML files that Postman 12 writes to a Git repository.
- **Save all.** Ctrl+Shift+S saves every changed request, flow and spec. Saving by itself when you stop typing is a new option in Preferences.
- **OpenAPI 3.2.** The new `query` operation imports, lints and compares. ([#268](https://github.com/kunalgoesbyken/gostman/issues/268))

### Fixed

- On Windows the app no longer closes when a file dialog opens or is cancelled. ([#272](https://github.com/kunalgoesbyken/gostman/issues/272))
- Saving a request while a workspace folder is being read no longer crashes the app.
- A long secret that you change is the one that gets sent, not the old one from the system keychain.
- If your proxy or certificate settings cannot be used at start, the app says so instead of sending without them.
- Large ids and numbers such as `1.50` keep every digit when a value from a response is used in the next request.
- Review comments can be added again.
- Postman exports from the app hide tokens and passwords in requests and folders, not only in variables.
- AWS and OAuth 1.0 signatures match what is sent, and an incomplete setup is named instead of going out unsigned.
- Closing a WebSocket yourself no longer shows an error.
- More Postman scripts run as they are: address parts, form bodies and `URLSearchParams`. ([#189](https://github.com/kunalgoesbyken/gostman/issues/189), [#194](https://github.com/kunalgoesbyken/gostman/issues/194))

### Changed

- `gostman fuzz` and `gostman negative` fail when nothing got an answer. Before, they passed.
- The install scripts and the GitHub Action check who signed the release when `openssl` 3 is there.
- The desktop app only installs an update whose signed file names that version.

There are many smaller fixes too: see the [complete list](https://github.com/kunalgoesbyken/gostman/blob/42d73582/CHANGELOG.md#unreleased).

Thanks to @nguyenthuthuyaa98-art for reporting #272.

## [1.35.0] - 2026-12-23

Importing a collection with a saved sign-in works again, large responses no longer freeze the window, and your work is much harder to lose.

### Highlights

- **Table view.** A JSON list opens as rows and columns you can sort, filter and paste into a spreadsheet. One value per line (NDJSON, JSON Lines) works too.
- **Responses that stop halfway.** The status, headers and the part that arrived stay on screen, and a slow or streaming response shows its text as it comes in.
- **Import again without copies.** Importing a collection you already have offers to update it, says what would change and keeps your own edits.
- **Compare runs.** The Runner, Monitors and `gostman run --compare last` list what changed since the previous run. `--retry` and `--strict` are new as well.
- **Flows for agents.** `gostman mcp` can list and run saved flows and show the calls of its session.

### Fixed

- Importing a collection with a bearer token, password, API key or OAuth setting no longer stops with "apiKeyLocation is not defined".
- An update also replaces the `gostman` command when an older copy is still running, and Gostman says when the two versions differ. ([#127](https://github.com/kunalgoesbyken/gostman/issues/127))
- Responses of tens of MB no longer freeze the desktop window.
- You stay signed in with OAuth 2.0 after a restart, and an expired token is renewed once for all requests that share it.
- A failed save shows **Not saved** with **Retry**, and a crash can no longer leave history, cookies or backups empty.
- Two tabs of the web app no longer overwrite each other's work.
- More scripts from Postman, Bruno and Insomnia run as they are, and the import summary names what could not be translated.
- `gostman load` uses the workspace you give with `--workspace`. ([#163](https://github.com/kunalgoesbyken/gostman/issues/163))

### Changed

- History keeps 1,000 requests by default instead of 50.
- `gostman run` hides secret values when it runs in a CI service. `--redact=false` shows them.
- A new request in a folder or collection with authentication starts on **Inherit**.
- Moving a request changes one file instead of every file in the folder, so Git merges have fewer conflicts.
- The first screen is available in German. ([#156](https://github.com/kunalgoesbyken/gostman/issues/156))

There are many smaller fixes too: see the [complete list](https://github.com/kunalgoesbyken/gostman/blob/ba5da096/CHANGELOG.md#unreleased).

Thanks to @Arunselvan-AS for reporting #127, and to @SleepyMoz and @nikitao13 for their pull requests.

## [1.34.1] - 2026-12-17

The self-hosted web app image for 1.34.0 failed to build, so this release publishes it. The app and command line are the same as 1.34.0.

### Fixed

- The self-hosted web app Docker image builds again. ([#122](https://github.com/kunalgoesbyken/gostman/issues/122))

## [1.34.0] - 2026-12-17

You can allow a host an agent was refused with one click, and short secret values no longer block saving or break the response panel.

### Highlights

- **Allow a refused host.** In **Agent activity**, **Hosts**, press **Allow** on a host the agent was refused, and **Revoke** to take it back. No restart and no file edit an agent could make itself. `gostman hosts` does the same from a terminal. ([#121](https://github.com/kunalgoesbyken/gostman/issues/121))
- **Patterns for `--allow-host`.** It takes a CIDR range such as `10.0.0.0/24` and a pattern such as `*.internal.example`. ([#121](https://github.com/kunalgoesbyken/gostman/issues/121))
- **Not a secret.** Mark a header as not secret with the lock button when a short value like `100` was being hidden. Authorization and Cookie headers cannot be marked. ([#122](https://github.com/kunalgoesbyken/gostman/issues/122))

### Fixed

- A short secret is hidden only when it stands alone, so `10008` and `ABC-146960` are no longer cut up or refused when you save. ([#122](https://github.com/kunalgoesbyken/gostman/issues/122))
- Request, folder and example names, tags and descriptions are no longer masked or refused. ([#122](https://github.com/kunalgoesbyken/gostman/issues/122))
- A kept response body is stored exactly as received, so an agent response no longer crashes the response panel. A body that cannot be shown offers **Raw** and **Hex**. ([#122](https://github.com/kunalgoesbyken/gostman/issues/122))
- A hostname written with look-alike characters can no longer pass for an allowed host. ([#121](https://github.com/kunalgoesbyken/gostman/issues/121))
- Wrapped base64 and the decoded pair of a Basic login are now hidden from agents. ([#122](https://github.com/kunalgoesbyken/gostman/issues/122))

### Changed

- Picking an earlier response now loads its request into the editor, and going back to the latest brings your unsent edits back. ([#110](https://github.com/kunalgoesbyken/gostman/issues/110))
- A secret shorter than 8 characters inside a longer word is no longer hidden; keep short secrets in a variable marked secret. ([#122](https://github.com/kunalgoesbyken/gostman/issues/122))
- Default names for imported requests no longer include the address's user, password or query values. ([#122](https://github.com/kunalgoesbyken/gostman/issues/122))

Thanks to @Arunselvan-AS for the reports behind #121 and #122.

## [1.33.0] - 2026-12-16

Earlier responses now show the request that produced them, and very large imports keep every request.

### Highlights

- **Request tab.** Pick any earlier response to see the method, full address, headers and body it was sent with. It replaces **Request body**, and Compare shows it too. ([#110](https://github.com/kunalgoesbyken/gostman/issues/110))

### Fixed

- A big import is no longer cut at 20,000 requests; the limit now follows the file size limit. ([#66](https://github.com/kunalgoesbyken/gostman/issues/66))
- A 30 MB OpenAPI spec with over 10,000 operations no longer drops your open tabs. ([#99](https://github.com/kunalgoesbyken/gostman/issues/99))
- Large imports show their progress and no longer freeze the window. ([#100](https://github.com/kunalgoesbyken/gostman/issues/100))
- Big YAML files import much faster: a 15 MB file went from 45 to 4 seconds. ([#98](https://github.com/kunalgoesbyken/gostman/issues/98))
- **Export as HAR** writes the request that was sent, not the last redirect. ([#110](https://github.com/kunalgoesbyken/gostman/issues/110))
- `gostman mcp` no longer hides an ordinary value because a JSON member is called `key`. ([#92](https://github.com/kunalgoesbyken/gostman/issues/92))
- A script can set **No timeout** with `req.setTimeout(-1)`. ([#94](https://github.com/kunalgoesbyken/gostman/issues/94))
- A monitor no longer hangs on a request set to **No timeout**. ([#96](https://github.com/kunalgoesbyken/gostman/issues/96))

### Changed

- In `gostman mcp`, a short plain value under `key` is now shown to the agent. Credential-like values stay hidden. ([#92](https://github.com/kunalgoesbyken/gostman/issues/92))

Thanks to @Arunselvan-AS and @jagdishjadeja for the reports behind #110 and #66.

## [1.32.0] - 2026-12-14

### Fixed

- A very large number typed into the **Timeout** field of a request no longer makes the send fail with "the request could not be read" ([#97](https://github.com/kunalgoesbyken/gostman/issues/97)). The field now stops at the largest number it takes, as an import does, and a request that already holds a larger timeout, from saved data or a script, is sent with the largest timeout instead of failing.
- A request set to **No timeout** now keeps it when exported to a curl script, a `.http` file or a Hurl file ([#95](https://github.com/kunalgoesbyken/gostman/issues/95)). The export writes `--max-time 0`, `# @timeout 0 ms` or `max-time: 0`, where it left the line out before, and the file imported back as the default timeout. Importing a zero timeout from curl, `.http` or Hurl now gives **No timeout**, as zero means in curl, instead of the default timeout.
- A curl or Hurl `--max-time` too large to count, such as `1e30`, now becomes the largest timeout instead of silently turning into the default timeout. One that is positive but under a millisecond, such as `0.0004`, becomes one millisecond.
- `pm.response.json()` and the text Gostman sends to an AI provider now read JSON that starts with a byte order mark ([#93](https://github.com/kunalgoesbyken/gostman/issues/93)). `pm.response.json()` failed on a bare value such as `"text"` or `123` with a mark in front. For the AI text, a response or request body with a mark was not read as JSON, so passwords and tokens in it were sent without the `{{redacted}}` mask; they are masked now. Contract checks, MCP results and the other places that read JSON through the same helper accept the mark as well.
- A Multipart file row with no file name is now a file in the code snippets and exports, not a text field ([#90](https://github.com/kunalgoesbyken/gostman/issues/90)). Before, **Generate code** and the copied curl command wrote it as an empty text field, the curl script export left it out and the HAR export wrote it with no file name, although the request itself already sent it as an empty file. The snippets now read `file.bin` for it and the exports write `body.bin`, as the `.http` and Hurl exports already did.
- Sending a Multipart file row that has no file now stops with a message instead of silently uploading an empty file ([#91](https://github.com/kunalgoesbyken/gostman/issues/91)). The message reads `the file field "name" has no file. Choose a file for it, or turn the row off`, and nothing is sent. It shows in the desktop app and the web app, and `gostman send`, `gostman run` and the MCP tools report it as a request that could not be sent. Rows that came from an import with only a file name, and rows with nothing chosen, are the ones affected. A file you chose that has no bytes still sends, and its row now shows `(0 B)` instead of `(no file chosen)`.

## [1.31.0] - 2026-12-14

### Added

- A request can wait for its answer without a time limit ([#82](https://github.com/kunalgoesbyken/gostman/issues/82)). Turn on **No timeout** in the request **Settings**, or in **Preferences** under **Requests** next to **Default timeout** for every request that sets no timeout of its own; Cancel still stops the request. `gostman send`, `run`, `flow run`, `load` and `mcp` take `--timeout none`, which also covers a coding agent that sends through `gostman mcp`. The web app's hosted relay still ends every request after 30 seconds, so there the box is disabled and says why; a local relay has no limit. Requests sent from scripts keep their 5 second limit.
- **View as** in the response toolbar shows the body as JSON, XML, HTML or Text instead of the type Gostman picked ([#81](https://github.com/kunalgoesbyken/gostman/issues/81)). XML bodies now open indented in a Pretty view.

### Fixed

- The desktop app now imports files of up to 128 MB, instead of stopping at 10 MB ([#66](https://github.com/kunalgoesbyken/gostman/issues/66)). A 30 MB Insomnia export, which never loaded before, now imports in well under a minute. `gostman import`, `gostman scan` and the coding agent's import tool use the same 128 MB limit (the first two stopped at 64 MB). The web app stays at 10 MB, and the messages that say a file is too large now name the limit of the version you are using. An OpenAPI file between 10 and 128 MB is no longer refused by the reader that checks it.
- An Insomnia export with more than 20,000 requests and folders no longer loses the extra ones without saying so. The import summary now says "Only the first 20,000 items were read; the rest were left out", as it already did for Postman and HAR files.
- The message for a zip file that expands too far named a smaller number than the real limit when the files in it were added up. It now names the limit. A file that is one byte over the limit now shows both sizes in bytes instead of two sizes that print the same.
- A JSON response that the server labels with the wrong `Content-Type`, such as `text/html`, is now shown as formatted JSON with the JSONPath filter, instead of only Raw, Preview and Hex ([#81](https://github.com/kunalgoesbyken/gostman/issues/81)). The same goes for `text/plain`, `application/octet-stream` and no type at all. Real HTML pages, bare values such as `123` and binary bodies are unchanged. `gostman send` and the MCP `send_request` and `last_response` tools report `application/json` for such a body, and `gostman tui` formats it.
- JSON that starts with a byte order mark is now read: the Pretty view, the filter, extract rules, scripts, `gostman send --select` and `gostman tui` all failed on it before ([#81](https://github.com/kunalgoesbyken/gostman/issues/81)).
- The **Body** tab no longer crashes the app on a Multipart request with a file row that has a name but no file ([#80](https://github.com/kunalgoesbyken/gostman/issues/80)). Imports from Postman, Insomnia and Bruno and request files in a folder workspace make such rows. The row now shows the name with "(no file chosen)" and **Choose file**, so you can pick the file again. The same goes for a File body whose file data is empty or not text.
- An error in one panel no longer replaces the whole window. The request editor and the response panel each show "This panel ran into an error" with **Try again** while the tabs and the rest of the window keep working.
- `gostman mcp` no longer hides ordinary words in request names, ids and folder names, such as `file` or `user` ([#80](https://github.com/kunalgoesbyken/gostman/issues/80)). It read the field names of Form URL-encoded and Multipart rows as secrets. It now hides the value of a row whose name looks like a secret (the value of `password`, for example), which also keeps that value out of `get_request`.

## [1.30.0] - 2026-12-13

### Added

- `gostman tui` has a command palette (`ctrl+p`) and a request filter (`/`) that find requests, environments and actions as you type. `R` runs every request in a folder and shows each result and failed check as it arrives, `H` lists this session's sends and reopens a response, and `V` shows the variables with secrets hidden. In the response, `/` searches, `f` filters JSON with a path such as `.items[].id`, `c` copies the body and `s` saves it. `y` copies a request as curl, `ctrl+e` opens a body in `$EDITOR`, unresolved `{{variables}}` are red, JSON is coloured, and the mouse scrolls, focuses and selects. Seven themes: `--theme`, `GOSTMAN_THEME`, `T` to cycle, and `mono` when `NO_COLOR` is set. See [Command line](docs/cli.md#gostman-tui).
- `gostman tui` shows a four-frame spinner while a request is being sent, and the status line of a new response flashes for two frames before it settles. Nothing redraws while the app is idle.
- Screenshots of `gostman tui` in the [command line reference](docs/cli.md#gostman-tui), and a [Posting alternative](https://gostman.com/posting-alternative) page for people looking for a terminal API client ([#76](https://github.com/kunalgoesbyken/gostman/issues/76)).
- Install lines for just `gostman tui` in the README and the command line reference, Slumber and ATAC alternative pages and a [terminal API client](https://gostman.com/terminal-api-client) page on the site, and an "Also in your terminal" band on the home page. The README now lists the Homebrew formula and the Scoop package for the command line.

## [1.29.0] - 2026-12-12

### Added

- `gostman tui` opens a collection in the terminal: a tree of requests, an editor for the selected request, the response with its tabs, and a Git tab to stage, discard, commit, fetch, pull, push and switch branches. It reads a Gostman workspace folder, a Bruno or OpenCollection folder and an export file; only a Gostman workspace can be edited, and the others are read-only. `--trust` lets the Git tab change anything; without it Git is read-only. `--env`, `--var`, `--var-from-env`, `--allow-protected`, `--allow-files`, `--allow-aws-profiles`, `--secrets` and the network flags work as for `run`. It needs a terminal and exits 2 when input or output is redirected. See [Command line](docs/cli.md#gostman-tui).
- Scripts can list exactly the variables a request or its folders define ([#68](https://github.com/kunalgoesbyken/gostman/issues/68)). `env.request.all()` returns only the rows of the request's own **Vars** tab and `env.folder.all()` only the variables of its folders, each unmerged: no environment, collection, global or session value is mixed in, even when the name is the same. Only enabled rows are listed, in the order of the tab (no sorting), and `env.request` and `env.folder` also have `get(name)` and `has(name)`. `bru.getAllRequestVars()` and `bru.getAllFolderVars()` return the same. The desktop app, the web app and `gostman run` list the same variables in the same order; a name that is a whole number, such as `10`, comes first in ascending order, like in any JavaScript object. See [Script API](docs/scripting-and-settings.md#script-api) and [Coming from Bruno](docs/coming-from-bruno.md).

### Fixed

- The address a pre-request script sets can be copied, and **Code** can show it ([#69](https://github.com/kunalgoesbyken/gostman/issues/69)). Open a request's row in the **Timeline** to read the full URL that was sent and press **Copy**. In the **Code** dialog, once a request has been sent and a script changed it (address, method, headers or body), a second selector next to the language switches between **As written** (the request as it is in the editor, still the default) and **As last sent (after scripts)**, which is what went on the wire. The selector is hidden when the two are the same.

## [1.28.0] - 2026-12-09

### Added

- **Sort A to Z** and **Sort Z to A** in the collection tree. They are in a folder's **More** menu (a top-level folder is a collection, so this sorts a collection too) and in the **Sort the top level** button next to the sidebar search. It is a one-time action, not a view: folders come first, then requests, each by name, with numbers counted by value so `Request 2` comes before `Request 10`. The new order is saved with the collection (in a workspace folder only the `order` in each file changes), shows a notice with **Undo**, and nothing sorts by itself afterwards. See [Sort A to Z](docs/collections-and-git.md#sort-a-to-z).
- Protected environments, so you do not hit Production by accident. Turn on **Protected** for an environment in the Environments dialog. A warning bar with its name shows above the request, and **Send**, the collection runner, flows, load tests, negative tests and WebSocket and other socket connections ask "Send to Production?" first (**Send, and do not ask again this session** skips the question until you close the app or switch the mark off and on). Monitors never send to a protected environment on their own, and an environment that inherits from a protected one is protected too. The command line and agents cannot ask, so `run`, `send`, `flow run`, `load`, `negative` and `mcp` refuse a protected environment with exit status 2 unless you pass `--allow-protected` (in the GitHub Action, `extra-args: --allow-protected`). The mark is saved as `protected: true` in the environment's file and kept in Gostman exports; other formats have no field for it. See [Protected environments](docs/variables.md#protected-environments), [Command line](docs/cli.md#protected-environments) and [Agents](docs/agents.md).
- Operating system variables in environments. In the desktop app, `{{process.env.NAME}}` can read a real environment variable of your computer, so a token that already lives in your shell profile does not have to be copied into a file. Trust the folder workspace, then list the names you allow under **OS variables** in **Environments**; only those names are read, and the list stays in the app's own data on your computer, so a clone or a pull cannot bring it in. A `.env` file next to `gostman.yaml` still wins. The values are always secret: they are hidden in previews, left out of history, exports and shared links, and never written to disk. The web app cannot do this and says so. See [Operating system variables](docs/variables.md#operating-system-variables).
- Link a request into other folders so you keep one definition. Right-click a request and choose **Copy as link**, then **Paste** into a folder or collection. The link sends the source request's current definition under its own name and folder, and takes authentication, headers, scripts and variables from the folder it sits in, so one request can run under another collection's base URL and credentials. A link shows a link icon, and **Open source request** opens the one place it is edited. Links run in the collection runner, monitors, flows, the mock server, `gostman run`, `send`, the documentation generator and the agent tools; one whose source is missing is reported as a failed request and the rest carry on. Deleting a request with links asks first and says how many links point at it. Only the Gostman format keeps a link, and only when its source is in the same export; every other format writes a full copy. See [Link a request in another place](docs/collections-and-git.md#link-a-request-in-another-place).
- Slow-network simulation. A request, a folder, a collection or one run can be sent as if over a worse link: choose **Network** in the request's **Settings** tab or a folder's **Network** tab, or in the Run requests dialog, with the presets Fast 3G, Slow 3G, High latency, Flaky (20% dropped) and Offline, or **Custom** latency, download and upload speed and drop rate. It covers HTTP, GraphQL, server-sent events, gRPC, gRPC-Web, Connect and remote MCP servers; WebSocket, Socket.IO and raw sockets are not simulated. A **Simulated** badge shows next to the status, the Timeline opens with a **Simulated network** row, and `gostman send --json` has a `simulated` object. On the command line `run`, `flow run` and `send` take `--network`, `--latency`, `--down`, `--up`, `--drop-rate` and `--seed`, and the seed is printed so a failing run can be repeated. Load tests and monitors always run with the simulation off. See [Simulating a slow or flaky network](docs/secrets-and-network.md#simulating-a-slow-or-flaky-network).
- AWS profiles and SSO for AWS Signature V4. Type a name in **Profile** (it accepts `{{variables}}`) and Gostman reads your AWS files the way the AWS CLI does: static keys, an SSO login (it uses the token `aws sso login --profile NAME` saved, and tells you to run that command when the token has expired) or a `credential_process` command. Keys typed in the request win over the profile, and an empty Region takes the profile's `region`. Profile keys are kept in memory only and hidden from agents and AI prompts. Profiles work in the desktop app, and in `gostman run`, `flow`, `send` and `load` with `--allow-aws-profiles`; the web app, agent sessions and folders you have not trusted stop with a message instead of sending unsigned. See [AWS profiles](docs/requests-and-responses.md#aws-profiles).
- Live gRPC streaming in the desktop app. Under the message editor, a method that streams has a **Live stream** strip: **Open stream** keeps the stream open, **Send message** sends the message in the editor again and again (a JSON array sends each element as its own message), **End stream** says you are done sending, and **Cancel** drops it at once. Replies are listed with a timestamp as the server sends them, then the headers, trailers and final status show when the stream ends. It works for client-streaming, bidirectional and server-streaming methods over the default gRPC transport. Live streams are not saved with the request and do not run in the runner, `gostman run` or flows, and the web app shows a note instead. See [Live streams](docs/protocols.md#live-streams).
- OAuth 2.0 **Implicit** grant in the **Auth** tab. It takes the access token straight from the sign-in answer, so it has no token URL, client secret, PKCE or refresh token. Gostman checks the `state` it sent, keeps the token until the `expires_in` the provider reported, and asks you to choose **Get token** again after that. Register the same Callback URL as for Authorization code. `run`, `send` and `mcp` cannot sign in, so pass an access token with `--oauth-token-env NAME`. See [Requests and responses](docs/requests-and-responses.md#auth).
- Kerberos (Negotiate) authentication. Choose **Kerberos (Negotiate)** for intranet APIs that answer `401` with `WWW-Authenticate: Negotiate`, and Gostman answers with a SPNEGO token and sends the request again (at most 4 rounds, and a final token from the server is checked). On Windows it uses your signed-in account; on macOS and Linux it uses the ticket from `kinit` (`KRB5CCNAME`, `KRB5_CONFIG`), or a username and password or a **Keytab file**. The service principal name is `HTTP/` plus the host you typed, and you can set another in **Service principal name**. It works in the desktop app and in `run`, `flow run` and `send`, not in the web app, an untrusted folder, `serve`, `relay`, `fuzz` or `negative`. `gostman mcp` leaves it off, so an agent cannot use your ticket, until you start it with `--allow-kerberos`, and then only for hosts on its allowlist. curl import reads `--negotiate`, and the curl script and Hurl exports write it. See [Kerberos (Negotiate)](docs/requests-and-responses.md#kerberos-negotiate).
- MQTT over TCP in the desktop app. In the MQTT protocol, `mqtt://host` connects over plain TCP (port 1883 unless the address has one) and `mqtts://host` over TLS (port 8883), next to the `ws://` and `wss://` addresses that already worked. They follow the app's proxy and certificate settings, headers are not sent over TCP (use **Auth** for the broker's user name and password), and the web app says it can reach brokers over `ws://` and `wss://` only. See [MQTT](docs/protocols.md#mqtt).
- Who last changed a file, and review comments, in a folder workspace that is a Git repository. A line under the request bar, the title of the folder settings and the variables of an environment reads `Changed by Ben · 3 days ago · Point get users at v2`; choose it to open the Git panel's **History** filtered to that file. Teammates can also review requests and folders without a server: open **Comments** on a saved request (or a folder's **Comments** tab), write Markdown, reply, **Resolve** and **Reopen**, and a badge in the sidebar counts open threads. Every comment is its own small file under `.gostman/comments`, so two people commenting on two branches merge without a conflict, and a comment moves with its request when you rename it. Comments are never sent, run or exported, appear in the Git panel and in **Copy change summary** and **Copy pull request description**, and are not read by AI features or `gostman mcp`. Both are desktop-only. See [Last changed by](docs/collections-and-git.md#last-changed-by) and [Review comments](docs/collections-and-git.md#review-comments).
- A proxy for one request or one folder ([#64](https://github.com/kunalgoesbyken/gostman/issues/64)). Open the request's **Settings** tab, or a folder's **Settings** and its **Network** tab, and choose **Proxy**: **Inherit**, **System proxy**, **No proxy**, **Custom proxy** or **PAC script**. A proxy address accepts `http`, `https`, `socks5` and `socks5h`, and the address and bypass list accept variables, so `{{proxyUrl}}` lets each environment use its own proxy. The nearest setting wins: `--proxy`, then the request, its folders from the inside out, the `network` section of `gostman.yaml`, the app's Network settings, then `HTTPS_PROXY` and `HTTP_PROXY` and the operating system's proxy. The app's Network settings gain **PAC script** too: the script is fetched once, kept for five minutes, and `FindProxyForURL` runs for every request. The Timeline and the status line say which proxy was used and why, `gostman send --json` and the run report carry a `proxy` field, and passwords in proxy addresses show as `xxxxx` everywhere. **Test proxy** under the fields connects to the proxy and opens a tunnel to the address you type, without sending anything to your API, and says whether the proxy can be reached, whether it wants a login, whether the login was refused and how long each step took. curl import reads `-x` and curl export writes `-x` and `--noproxy`. The command line takes `--proxy` with `pac:<address>`, `system` and `none`, and `--proxy` wins over a proxy set on a request or folder. A request or folder proxy is not applied in a folder you have not trusted, in the hosted web app or a server started with `gostman serve` (their **Proxy** fields say so), under `--proxy`, or by an agent limited to allowed hosts; imports never bring a proxy, and an agent cannot set one and sees a saved one with the password masked. See [Proxy for one request or folder](docs/secrets-and-network.md#proxy-for-one-request-or-folder).

- Proxy sign-in with NTLM and Negotiate (Kerberos). **Sign in to the proxy** under a custom proxy address picks **None** (Basic from the address), **Negotiate** or **NTLM**. Both work for `http://` requests, which carry `Proxy-Authorization` through the proxy, and for `https://` requests, gRPC, WebSocket, MQTT and raw TCP, which get a `CONNECT` tunnel; a multi-step sign-in runs on one connection. NTLM takes the user name and password from the address (`DOMAIN\user` or `user@domain`) and never your Windows sign-in. Negotiate also works with a PAC script or the system proxy. Neither works through SOCKS. curl import and export read and write `--proxy-ntlm` and `--proxy-negotiate`, and the Timeline names the sign-in used or refused. An agent started without `--allow-kerberos` is told to restart `gostman mcp` with that flag. See [Proxy](docs/secrets-and-network.md#proxy).
- WebSocket, Socket.IO, GraphQL over WebSocket, MQTT and raw TCP follow the request and folder proxy like HTTP does, and the session log and the WebSocket toolbar say which proxy was used. A proxy cannot carry UDP: a UDP request is refused with a message naming the proxy when a request, folder, workspace or `--proxy` proxy applies, and is sent directly (the Timeline says so) when only the app's or the system proxy would. See [Proxy for one request or folder](docs/secrets-and-network.md#proxy-for-one-request-or-folder).
- The system proxy on Linux is read from GNOME (`gsettings`) and KDE (`kioslaverc`), including a PAC address and ignored hosts, before the environment variables. Automatic detection (WPAD) is not supported. See [Proxy](docs/secrets-and-network.md#proxy).

### Fixed

- Importing a large Postman collection (or any large file) in the hosted web app ([#66](https://github.com/kunalgoesbyken/gostman/issues/66)). The imported result is several times the size of the file, so a collection of about 1.5 MB already went over the 4.5 MB the hosted function can answer with and the import failed. The web app now sends big imports and gets the result back compressed, and the import limit is the same 10 MB as in the desktop app (a result up to 40 MB). Other web tools (OpenAPI viewer, lint, diff) keep their limits.
- The landing page tells Mac visitors how to open the app the first time ([#67](https://github.com/kunalgoesbyken/gostman/issues/67)): the app is not notarized, so macOS says it "could not verify Gostman is free of malware" until you choose **Open Anyway** in **System Settings**, **Privacy & Security**, or install with Homebrew.
- A connected WebSocket or MQTT session no longer moves to the next request you open from the sidebar. Before, that request replaced the preview tab and took over the live connection, its log and its Disconnect button; connecting now keeps the tab.
- The secret redactor behind exports (**Include credentials** off) now hides Kerberos and WS-Security passwords. Before, they were left in the file in plain text.
- Opening a live gRPC stream against a protected environment now asks "Send to Production?" like **Send** does, instead of opening it without a question.

## [1.27.0] - 2026-12-08

### Added

- Open Gostman from your file manager. On Windows the installer adds **Open with > Gostman** for `.yaml`, `.yml` and `.json` files and **Open in Gostman** on folders (under **Show more options** on Windows 11), as a component you can untick (`/EXPLORER=0` for a silent install); your default program for those files does not change, and the uninstaller removes every entry. The Linux app entry and the macOS app list Gostman for YAML files and folders too (the macOS part is untested). A request file inside a folder workspace opens that workspace and the request, a folder opens its workspace (an untrusted one stays restricted, as with **Open folder**), a Postman, OpenAPI or Gostman export outside any workspace goes to the import review, and anything else shows a short message. Also works when Gostman is already running. See [Folders, mock server and capture](docs/workspaces-and-mock.md#open-from-your-file-manager-desktop).
- Free API tools on the website, at [gostman.com/tools](https://gostman.com/tools), with no account: curl to code (one page per language, 20 languages, using the app's own curl parser and code generator), a HAR viewer, a HAR sanitizer that redacts cookies, tokens and other secrets before you share a capture, HAR to curl, HAR to Postman collection, an HTTP header inspector with security, caching and CORS checks, a Set-Cookie parser, a JWT decoder with signature checks, and an OpenAPI viewer. Every tool has **Open in Gostman**, which opens the result in the web app through an encrypted share link. Each page says where its input goes. The site header and footer link to them, and the docs describe them in [Import and export](docs/import-export-and-specs.md#free-tools-on-gostmancom).

### Changed

- The command palette is easier to scan. Each row is one line with the command's name and shortcut, commands are grouped under headings such as Request, Features, Collections and App before you type, and the line at the bottom says what the highlighted row does next to the keys to move, open and close. The search box no longer draws a second outline inside the palette.
- Preferences has a gear button in the header, next to Help, and Ctrl+, opens it in the desktop app. It used to be only in the status bar and the command palette.
- Hover looks the same everywhere. Buttons, tabs, menus, lists and sidebar rows all use one hover colour that follows your theme, and a selected row has a small coloured bar on its edge so it never looks like a hovered one. Rows you cannot click, such as the response Headers and Cookies tables, no longer light up when you point at them.
- Dialogs are calmer and flatter. The boxes inside them are gone (the import drop area and results, the export report, the secret scan warning, the share link and its list, update and backup panels, the delete-all-data warning, the load test figures): they are plain text with spacing and thin lines now. Every dialog that blocks the app dims the page the same way, so Environments and Preferences no longer float undimmed while a smaller dialog dims. The tool dialogs show their title and what they do in one header, and What's new fits its text instead of opening a tall window. The welcome panel on first run is flat too, with clearer headings, and the smallest text (request method labels, the version in the status bar) is a little bigger.

### Fixed

- The Windows installer now finds a WebView2 Runtime installed for all users. Since 1.25.0 it looked in the wrong registry place, so every install and update ran the WebView2 setup again, and an install without internet could warn that WebView2 "could not be installed" when it already was.
- After you trusted a folder, the response panel kept showing "Folder not trusted" with its Trust button, and a closed tab showed it again when reopened. Trusting a folder now clears that error from every open tab (the response, its list in the response history, the OAuth 2.0 and MCP messages), and **Trust this folder** in the response panel sends the request again once you confirm.
- A dialog no longer opens on top of another dialog. A confirmation, a rename prompt, a message, the variable prompt or a second dialog (Secret managers or the value editor from Environments, Keyboard shortcuts or Delete all data from Preferences, What's new from About) now takes the place of the one it was opened from, so only one dimmed layer is on screen, down from three in a chain such as Environments, Value editor, confirmation. The first dialog stays as it was underneath and comes back with the same tab or section, scroll position, filter text, selected row and unsaved edits, and focus on the button that opened the next one. The new dialog has a **Back** button with the name of the previous one in its header; Esc and a click outside also go back one step, and the close button closes the whole chain. A confirmation that used to open hidden behind the value editor is now always visible.
- The onboarding tour card hides while any dialog or tool window is open, not only the dialogs from a fixed list, and returns when it closes. A message such as "Request deleted" with Undo now shows above an open dialog instead of behind its dimmed layer, and stays above the tour card.

## [1.26.0] - 2026-12-01

### Added

- JSON request bodies accept comments ([#56](https://github.com/kunalgoesbyken/gostman/issues/56), thanks to @AbhinavG786 in [#59](https://github.com/kunalgoesbyken/gostman/pull/59)). In the JSON body editor, Ctrl+/ comments out the selected lines (Cmd+/ on macOS) and Shift+Alt+A a block, comments show muted, and Format keeps them. They stay in the request, its file in a workspace folder, Git diffs and Postman exports, and are left out of what is sent, the code snippets, Copy as cURL, `gostman export --format curl` and generated docs. A comma left before a closing bracket by a commented-out last field is dropped; a trailing comma in a body with no comments is sent as written. A commented-out `{{variable}}`, prompt or secret reference no longer asks for a value or resolves. Ctrl+/ still opens Keyboard shortcuts outside the editors.
- Responses are kept in History ([#57](https://github.com/kunalgoesbyken/gostman/issues/57)). Each request keeps the status, headers, cookies, body and timing of its last 10 sends, with the request as it was sent, after a restart too. Before, History kept only each call's status, time and size, and a reopened request said "No response yet" even with five calls behind it. A request opened with no response shows its latest kept one; selecting a call in History, or **Show response** in the Calls tab, shows that call's response; **Open the request as it was sent** opens that send's request in a new tab without touching your edits. **Earlier responses** now shows its count, lists the date for earlier days, and has **Delete this response** and **Clear this request's history**. Preferences, Requests: **Keep responses in history** (on by default), **Responses kept per request** (1 to 100) and **Largest body kept** (1 to 50 MB; a larger response keeps its status, headers and timing). Clear history and Delete all data delete the stored responses too. The desktop app keeps them in its data folder, the web app in the browser.
- Responses from the command line and coding agents show up in the desktop app's History with their source. `gostman mcp` keeps every response the agent gets (turn it off with `--keep-responses=false`), and `gostman run`, `flow` and `send` do with `--keep-responses`; the app picks them up within a few seconds and labels them with the command or the MCP session name (`--session`). They go to the app's data folder, never the workspace, and hold only what the command or agent was shown: an agent's responses hide every variable value as its answers do, `send`, `run --redact` and `flow --redact` hide secret values, and plain `run` and `flow` keep what they print. Requests that arrive this way lose their scripts, OAuth sign-in, local commands and file reads before they reach History. When History is full, requests only the command line or an agent sent leave before your own.
- An Accessibility page in the docs (`docs/accessibility.md`): the keyboard map, what screen readers are given, themes, contrast and reduced motion, a contrast table for every built-in palette, and a list of known gaps. It makes no WCAG claim and no screen reader claim.
- A skip button, the first Tab stop in the window, that moves focus to the address bar. The sidebar has a name for screen readers.
- The command palette announces how many results match what you typed. The response panel announces "Sending request" while a send runs.
- Each row of the header, query and form tables is named "Row 1", "Row 2" and so on, and the empty last one "New row".
- **Interface: Basic or Full** in Preferences, Appearance. Basic keeps the collections tree and History, the address bar, the Params, Headers, Body and Auth tabs, the response, the environment picker, Import and the command palette on screen, and hides the Flows, Specs and Search sidebar tabs, the Tools menu, the Vars, Extract, Checks, Notes and Settings tabs, the Examples button, the Variables view switch, the Load test button, and the Network, Git and Cookies items of the status bar. Nothing is turned off: saved data, the command line and shortcuts are unchanged, the command palette and Explore features still find and run every feature (running one shows just the tab or sidebar tab it needs), and a request that already has variables, extract rules, checks or scripts, notes, or changed settings, a description or tags still shows that tab. A new profile with no data starts in Basic and the Welcome page offers the choice; everyone else stays in Full. **Use the Basic interface** and **Use the Full interface** in the palette switch at any time.
- An environment that inherits from another now shows what it gets. Under its table, **Inherited variables** lists each variable with the environment it comes from, and **Override** copies one into this environment so you can change it there. The hover preview and the Vars tab say where an inherited value comes from, for example `Environment: Base`.
- A chain of environments that cannot be used is refused with a clear message instead of being half used: a loop (an environment inheriting from itself, directly or through others), a parent that no longer exists, more than 5 levels of parents, or a parent that is not offered to the same requests (a shared environment can inherit only from shared ones, a collection's from shared ones or its own collection's). The app does not send and names the link, the Environments dialog warns on that environment, `gostman run`, `send`, `flow`, `negative` and `mcp` stop before sending, and the agent's `list_environments` shows a `problem`. **Inherits from** offers only parents that fit.
- The Git panel shows changes as API changes. Each changed request, folder and environment file is read with the loader Gostman uses to open the folder, and its row says what changed ("URL changed from ... to ...", "Headers: X-Api-Key added and Authorization changed", "Moved from ...", `Request "Get users" added`) instead of showing YAML lines. A pre-request or post-response script that changed is flagged in the row and in a warning above the diff, because scripts run when the request is sent.
- **Copy change summary** copies a plain-language description of the changes in the panel, and **Copy pull request description** (Remotes) one for the whole branch compared with `main`, for pasting into a pull request. No AI, nothing is sent anywhere, and no secret values are in it.
- Vim keys in every code editor, off by default: Preferences, Fonts, **Editor keys**, **Vim**. It covers request bodies, scripts, the spec editor, saved examples, gRPC messages, MCP arguments, flow steps, folder settings, variable values and the response comparison (read-only there). A strip under the editor shows the mode (NORMAL, INSERT, REPLACE, VISUAL, VISUAL LINE, VISUAL BLOCK), `:w` saves and `:q` closes the tab, the same as Ctrl+S and Ctrl+W. Gostman's own shortcuts, including the ones you changed, keep working inside the editors and win over a Vim key they share (on the desktop app Ctrl+B, Ctrl+P, Ctrl+N and Ctrl+W); change or remove the shortcut to get the Vim key back. In Normal mode Esc closes a dialog the editor sits in; in Insert and Visual mode it goes back to Normal. Vim support is loaded only when you turn it on, so it adds nothing to the first load.
- **Agent activity** window in the desktop app (command palette, Explore, status bar while open). Sessions groups what coding agents did through `gostman mcp` by session name: every call with its time, method, request, address with secrets masked and status (select one to open it with its response), the hosts the session called, and the requests and environments it saved or changed. Hosts lists the hosts agents can call and why each is allowed (which of your saved requests send to it, or localhost), marks a host agents called that no saved request reaches, and lists the requests an agent created or re-addressed and the values it wrote, which never widen the list. It reads History and the `.gostman` files of the open workspace folder; nothing new is stored. On the web the window explains that it needs the desktop app.
- Speed and memory benchmarks (`docs/benchmarks.md`): measured start time, folder opening (up to 20,000 requests), large responses (up to 100 MB offered) and script cost for the command line, with the machine, the exact commands and the steps to measure Postman, Bruno and Yaak the same way. The desktop-window numbers are marked not measured, with the command to run them.

### Changed

- History is now the sidebar's second tab, and the menu for the tabs that do not fit is a small arrow, so History no longer hides in **More** at the default sidebar width. A sidebar order you set yourself is kept.
- **Earlier responses** ticks the response on screen, shows each one's status in its colour with its time and size, and lists **Latest response** whenever there is one.
- Times in History, **Earlier responses** and the "Showing the response from" line use the same format, and History rows keep their method and name lined up whatever the time.
- Some status and code colours in the dark Slate, Paper, Moss, Dusk and Ocean palettes, the dark Neutral sidebar and the light Paper and Dusk sidebars were below 4.5:1 on hover rows and badges. The error red and null colour, the info blue and the boolean purple are a little lighter in dark mode, and the string green a little darker in light mode.
- The icons on a hovered History row are 75% strong instead of 60%, so they pass 3:1 on a white background.
- The workspace menu closes with Esc or Tab and puts focus back on its button, and Home and End work in it. Its pin, rename, reveal and forget buttons are menu items.
- Menus have a name for screen readers, and the list of a drop-down has the same name as its button.
- The Explore features groups are toggle buttons with a pressed state, since they filter a list and never had arrow keys or panels. Pressed buttons use the highlight colours in Windows high contrast mode.
- The unsaved dot on tabs, flows and specs is an image with the text "Unsaved", and the scrolling lists of captured requests, mock routes and Git diffs are regions with a name.
- The tab strip's page buttons jump instead of gliding when the system asks for less motion.
- Collection tree rows and menu items indent from the start edge, so right-to-left layouts indent from the right.
- The Params tab shows its note, "These rows mirror the query string in the URL", as text under the table instead of behind an info icon, so the space under the rows says what the table does.
- Global environments that inherit from another follow `extends` in the command line and in agent sessions too, as they already did in the app. Before, `gostman run` used only the first global environment's own variables.
- `list_environments` lists the variables an environment inherits, the parent it extends (`extends`) and the secrets it inherits.
- `gostman mock --env Staging` serves the variables Staging inherits, not only its own, and leaves out variables that are switched off.
- Preferences docs: Editor font size and Wrap long lines are listed under Fonts, where they are in the window.
- The coding agents page, README and `docs/agents.md` now start with how `gostman mcp` keeps an agent safe: values masked from the agent, only hosts you allow, it runs on your machine, and you can see everything it did.

### Fixed

- A variable switched off in a child environment hid its parent's secret-manager reference on the command line, so the value stayed empty. The parent's reference is read again.
- A variable named `__proto__` saved from the Environments table was lost.
- A chain of many environments (thousands) took seconds to walk on the command line; it now stops at the 6th link.
- The Git panel no longer shows secret values. A diff of a header such as `Authorization`, a password in an authentication section or an address, a token in a query parameter or a JSON body, a secret variable, and any known token format is shown hidden (`*** (` and a short fingerprint, so a changed secret still shows as changed). This covers the Fields and Lines views, History, the conflict editor's field comparison and the text sent to AI to suggest a commit message, which used to carry the raw diff.
- A request file renamed and staged is compared with its old content, not shown as a new file.

## [1.25.0] - 2026-11-30

### Added

- `install.sh` and `install.ps1`, a one-line install of the command line that checks the download against `SHA256SUMS`: `curl -fsSL https://gostman.com/install.sh | sh` on macOS and Linux (to `~/.local/bin`, or `/usr/local/bin` as root) and `irm https://gostman.com/install.ps1 | iex` on Windows (to the `cli` folder of the Windows installers, added to your user PATH).
- The command line for Linux on ARM and Windows on ARM: `gostman-cli-linux-arm64.tar.gz` and `gostman-cli-windows-arm64.zip`. The GitHub Action now works on ARM runners, and checks the archive against `SHA256SUMS` before it runs it.
- The Windows uninstaller asks whether to also delete your Gostman data (requests, history, saved tokens), and the answer is No unless you say so. `/PURGE=1` does it in a silent uninstall (`/PURGE=0` keeps it). The data, the saved tokens in the Windows Credential Manager and the window settings are removed together.
- The Windows installer has a **Launch Gostman** box on its last page.
- After an update to a version with no new features to list, Gostman shows "Updated to vX.Y.Z" once, with a link to the release notes.
- The getting started page has an Uninstall section for Windows, macOS and Linux and a Check your download section.
- Import curl commands: paste one or more into Import, pick curl in the Format list, or open a `.sh`, `.curl` or `.txt` file. Each command becomes a request, and a `# comment` right above a command names it, so the curl script Gostman exports imports back with its names. `;`, `&&` and `|` end a command, a leading `sudo` or `NAME=value` is ignored, `$NAME` becomes `{{NAME}}`, and a command that could not be read is listed with the reason while the others still import. `gostman import` and the MCP import tool read them the same way. Before, pasting a curl into Import, which its description offered, failed with a YAML error.
- A raw HTTP request (`GET /path HTTP/1.1` with a `Host` header) pasted into Import becomes a request.
- When the web version cannot reach an address because it is local or private, the error explains why and offers **Use a local relay**, which switches to the local relay and opens Preferences, Privacy, and **Get the desktop app**. The landing page says the same under **Try the web version**.
- Preferences, Privacy shows how to install the `gostman` command for your system, with a copy button, once you pick the local relay. The same hint appears under every `gostman` command the web version shows, such as in the runner and on desktop-only tools, and the getting started docs list the Homebrew and Scoop installs.

### Changed

- The runner opens at once on a big collection: 45 ms instead of about 0.9 s for 5,000 requests. Its list scrolls the same way the sidebar does, and Select all and Select none still cover every request.
- Large folders load faster: a 5,000-request folder is ready in 1.8 s instead of 2.2 s on a slow CPU, and the desktop app moves 4.1 MB instead of 10.3 MB to show it.
- Runs with scripts use about 40% less CPU and memory: 400 scripted requests went from 22 s to 13 s of CPU and from 4.2 GB to 2.5 GB allocated.
- The landing page loads the web app ahead of time only on a fast connection. On a slow or data-saving one it waits until you point at **Try the web version**.
- On Linux, the desktop app is installed as `gostman-desktop` and `gostman` is the command line, in the same `.deb` and `.tar.gz`. Before, the app took the name `gostman` and shadowed the command line. The download menu offers the AppImage first on Linux.
- On macOS, the install steps now lead with `brew install --cask kunalgoesbyken/tap/gostman`, and the first launch steps use System Settings, Privacy & Security, Open Anyway, because the right-click Open trick no longer works on recent macOS.
- Uninstalling on Windows keeps your window settings and open tabs along with your data, unless you choose to delete your data.
- If Gostman is running, the Windows installer and uninstaller stop with a message and a Retry button, instead of leaving files behind.
- If the Windows installer cannot install the WebView2 runtime, it says so and where to get it, instead of finishing silently.
- Pasting several curl commands into the address bar fills the request from the first one and offers **Import all**; `curl.exe`, a full path to curl and a copied `$ ` prompt are recognised too.
- A web address pasted into Import, or typed into its address field without `https://`, is fetched and read whatever it holds: a collection, a spec or a HAR file. A web page or an address that is not importable offers **Open as a new request** instead of failing.
- Pasted text Import cannot read names what it looks like when it can: wget, HTTPie or PowerShell commands, `fetch()`, axios or Python `requests` code, a Postman API key, or JSON with a syntax error and its line. The JSON the Postman API returns for a collection or environment imports as it is.
- The web version says when a file is over its 4.5 MB import limit before sending it, and an empty file says it is empty.
- JSON responses open far enough to show their content: GraphQL ones three levels deep like MCP ones, and any response wrapped in single-key objects, such as `{"data": {"country": {...}}}`, one level deeper per wrapper (up to level 4). Before, a GraphQL result opened as `data > country > {...}`. A depth you chose for a request still wins.
- Get started checks what you did, not only that you tried: **Send a request** needs a response, **Save it** needs a request of your own (not the sample collection), and **Add a variable** needs a variable with a value that a saved request uses. The step opens the environment with `baseUrl` ready to fill, its legend uses the same colours as the address bar, and the tour skips its first step once you have sent a request and stays out of the way while a dialog is open.
- The tutorial and the example collections use `baseUrl`, like the app.
- Errors in the web version say what to do next and offer the button for it. A blocked address shows **Use a local relay** and **Get the desktop app** wherever it happens: OAuth Get token and Discover, gRPC and MCP Load, MCP Sign in and the GraphQL schema. A timeout shows the seconds and **Open Settings**, or says when it hit the server's own limit. A relay that is offline, busy or answers with an error gets **Try again**, and a local relay that cannot be reached gets **Open relay settings** and **Switch to hosted relay**. Requests only the desktop app can send (raw TCP, UDP and NATS, `{{$file}}`, files from disk, local MCP servers) say so under **Not available in the web app** and are not added to history.
- Network errors name the cause: a host that could not be found, an expired or untrusted certificate, a plain HTTP server on an `https://` address, a gRPC address that answered with a web page, a redirect loop (turn off Follow redirects), `mqtt://` (use `ws://`), `http//` without the colon, and a space in the host. A WebSocket that closes without a reason gets a hint, `ws://` from an https page says to use `wss://`, and headers a browser cannot send on a WebSocket, including those from Auth and folders, are named.
- A self-hosted `gostman serve` explains blocked addresses with `--allow-private` instead of pointing at the hosted relay, and a script that runs out of time says where to raise the limit.

### Fixed

- Uninstalling the all-users Windows installer looked for the window settings in `C:\ProgramData` instead of your own profile.
- An Insomnia export with an API spec inside, or a Postman collection that mentions Swagger in its description, is no longer read as an OpenAPI document.
- Import labels the curl and Firecamp formats, calls HTTPie's format HTTPie collections, and its drop hint lists every format it reads.
- The landing page and the feature list name every export format, and say which features need the desktop app or the command line.
- `gostman run` on a file of another format names the format and suggests `gostman import`, and `gostman send curl ...` explains that `send` takes a saved request or a method and an address, and how to import the command first, instead of sending a request to `curl`.
- A very large timeout no longer fails a request at once with a negative number of seconds.
- The size-limit notice offers a local relay or the desktop app only on the hosted relay, and the attachment limit no longer blames the hosted proxy when another relay is in use.

## [1.24.0] - 2026-11-27

### Added

- `gostman run --row-label <column>` names each iteration of a data-driven run by a column of its row, so a failed check in the text, JUnit, Markdown and HTML reports reads `Login [iteration 3: expired token]` instead of only the number; the JSON report adds `label`.
- A Windows installer that needs no administrator rights (#54): `Gostman-windows-amd64-user.exe` installs into your user profile with its own shortcuts and uninstaller, and updates itself without a prompt. The download menu on the site now also lists it, the portable build and the command line archives for every system, and offers the no-admin installer first.
- Both Windows installers include the `gostman` command line (#54), in a `cli` folder next to the app, with a components page to leave it out and to add it to the PATH. A PATH longer than the installer can read is changed through PowerShell, and is left alone, with a message naming the folder, when that is not possible or the install folder has a `;` or `%` in its name. A silent update keeps what the installed copy had (one installed before the command line existed gets it, without a PATH entry), `/CLI=0` and `/PATH=0` leave the command line or the PATH entry out of a silent install and `/CLI=1` and `/PATH=1` bring them back, an update works while `gostman` is running (for example under the VS Code extension) and leaves a copy that is still in use as it was, and the VS Code extension finds the installed command without a PATH entry.
- `Gostman-windows-amd64-portable.zip` (#54): the portable app with the `gostman` command line in a `cli` folder beside it. When the app updates itself, it replaces `cli\gostman.exe` as well, with the same signed checksum check, so the two never drift apart.
- `gostman run --row 3,7` reruns only those rows of the data file, in file order, each with the iteration number, `iteration` and `iterationCount` it had in the full run, so the names in the report match the run that failed.

### Fixed

- Uninstalling Gostman on Windows removes only the files the installer wrote, so a folder you chose that holds other files keeps them. Installing the all-users and the current-user installer on the same machine now asks first.
- The response panel can be resized in the **Right** layout (#53): drag the line between request and response, use the left and right arrow keys on it, or double-click it to reset. The width is remembered separately from the height in the **Below** layout. When the window or the open sidebar leaves too little room for both panes, the response moves below the request instead of squeezing it, and collapsing the response in the Right layout shrinks it to a slim column.
- The top bar no longer overlaps itself in narrow windows: the environment picker stays inside its space, and Tools, Import and Install app show only their icons when there is no room for their labels.
- Flow files with a step kind such as `constructor` or `__proto__` no longer break opening the flow, and a header name with a quote in a Thunder Client or Hurl import no longer breaks its check.
- A gRPC-Web server that sends a `grpc-status` outside the valid range is reported as Unknown instead of being read as a different status.
- `gostman run` reports a failed check with the value it found again, such as `The value was 401`, in every report, JUnit included, instead of `Value is not an object: The value was {{value}}`. The command line's script engine leaves a global regular expression where `replace` stopped, so once one message had been filled in, the next message with a value lost its placeholder; messages now look for placeholders with a fresh pattern each time.

## [1.23.0] - 2026-11-19

### Added

- Minimize tool windows to the status bar (#52). Every tool window has a minimize button; the window hides and its work goes on. The status bar shows each tool that is open, minimized or still working, with what it is doing (the mock server's port, captured calls, active monitors, *5 of 8* for a run, requests sent by a load test). Green means running, amber means Capture is holding requests for you, red means a request in a run failed, a monitor is failing, a load test had errors or negative tests found problems. Runs, load tests and negative tests fill a progress bar under their entry. Click an entry to bring the window back or minimize it again; the button beside it starts or stops the mock server, the capture and the load test, stops a run, and pauses or resumes all monitors. When a minimized run, load test or negative test finishes, or a hidden capture holds a request, a notice says so with **Show**.
- **Live** in the status bar lists the WebSocket connections, SSE streams (including ones reconnecting on their own) and flow runs open in any tab, with **Show** and **Stop** for each, and their tabs carry a dot.
- New tool windows open offset from the ones already open instead of on top of them.

### Changed

- **Negative tests** is a tool window like **Run requests**: it stays open beside your work, can be minimized, and shows its progress in the status bar. Closing it stops the run; before, a run went on with nothing showing it and no way to stop it.

## [1.22.0] - 2026-11-19

### Added

- Tool windows: **Mock server**, **Capture**, **Monitors**, **Run requests** and **Load test** open as windows beside the app instead of blocking it. They dock at the bottom end of the window, so you can keep sending requests, switch tabs and use the sidebar while a mock serves, a capture records or a run goes on. Several can be open at once; the last one you used is on top, Esc closes only the window that has focus, and opening one that is already open brings it forward with its state kept, so a running run or load test is never reset. On phones they still open full screen (#52).

### Changed

- An alignment pass across the app: rows, toolbars, notices and tables in dialogs share one inset, forms use one column width, the welcome panel's two cards are the same size, and the response bar, request bar, spec toolbar, flow lanes, step editor, GraphQL editor and docs sidebar line up. The Settings tab's hint now matches the protocol of the request.
- Scripts start faster: every script stage used to build all the app's text before running, and now builds only what it reads. A sandbox starts with about 10 MB instead of 26 MB, and `gostman run` on 400 requests with one post-response script each took 31 s instead of 85 s.
- Sending a request that has scripts no longer works out the hosts of every saved request each time: with 5,000 saved requests the first send took 1.8 s instead of 6.9 s. Typing in a header row is about three times cheaper with 40 headers, and typing in a large body about twice.
- The engine adds stored cookies to a request's cookie jar only for the sites the request reaches, and reads a response of known length into one buffer of the right size.
- The web app's offline cache downloads 618 KB (compressed) when it installs instead of 1,035 KB: it holds the first workspace screen, and the rest is fetched in the background once the app is idle, so every panel still opens offline. The web build no longer bundles Node polyfills, and the documentation screenshots are lossless WebP.
- Desktop: cookies are kept in their own file, `cookies.json`, next to `gostman.json`, as the history already is. A response that sets a cookie no longer rewrites your collections: saving the cookies takes about 2 ms instead of 400 ms next to 2,000 saved requests and about 1 ms instead of 1.4 s next to 10,000. The cookies move on the first start, backups still hold them and restoring a backup restores its cookies. Going back to 1.21 or earlier after this shows no cookies.
- Desktop: starting the app no longer decodes your data file twice just to find the network settings and the history, and the automatic backup runs in the background. With 2,000 saved requests the work before the window can load its data takes 60 ms instead of 340 ms.
- Desktop: a saved request no longer stores empty authentication and request options, which halves the data file (6.7 MB to 3.6 MB with 2,000 requests) and speeds up every save and load.

### Security

- The script sandbox is served with its Content-Security-Policy again, in the web app, the desktop app and `gostman serve`. The build had started naming the worker file `sandbox.worker-<hash>.js` while the policy matched `sandbox.worker.`, so scripts ran with the network globals removed but without the policy that also refuses network loads. Both builds now name every worker `<name>.<hash>.js`.

## [1.21.0] - 2026-11-19

### Changed

- Desktop: the request history is kept in its own file, `history.json`, next to `gostman.json`. Saving the history after a send no longer rewrites your collections, and saving a request no longer rewrites the history. With the default history size, a history save takes 25 ms instead of 88 ms next to 200 saved requests and 27 ms instead of 498 ms next to 5,000; saving a request takes 28 ms instead of 91 ms and 342 ms instead of 590 ms. The history moves on the first start; backups still hold it, and restoring a backup restores its history. Going back to 1.20 or earlier after this shows an empty history.
- The app loads less before the first screen: YAML, HTML and JavaScript highlighting, the response compare view, the Auth, Vars, Extract, Checks, Notes and Settings tabs, the Flows, Specs and History lists and the Timeline and Request response tabs load when first opened, and are fetched in the background once the app is idle. The desktop start-up script is 1,275 KB instead of 1,356 KB and the editor 466 KB instead of 641 KB; the web app downloads 456 KB instead of 480 KB (compressed) before it shows.
- Smaller downloads: the Windows installer is compressed with LZMA instead of zlib, and the apps and the command line are built without gRPC's debug pages, which Gostman never served. The command line is 0.6 MB smaller and the desktop app 0.3 MB.

## [1.20.1] - 2026-11-19

### Changed

- The desktop app and the command line parse JSON about twice as fast: they are built with the `encoding/json` engine that Go 1.27 turns on by default (`GOEXPERIMENT=jsonv2` on Go 1.26). This covers every call between the window and the app, the data file and CLI reports.
- The desktop data file is written without indentation, so it is about 30% smaller. Saving the history after a send takes 78 ms instead of 131 ms with the default history size, and 275 ms instead of 542 ms with 5,000 saved requests; loading the data takes about 30% less time.

### Fixed

- Calls chart: bars of calls sent close together no longer overlap; they are set side by side, never more than a few pixels from their time, and a dense burst is drawn as thin bars at its time. Dragging across bars zooms to those calls. The chart keeps its height and text size on wide panels instead of growing with the width, the longest duration label is no longer cut off, and the From and To labels drop the year when the chart is too narrow for both (#38).
- Calls chart: hovering anywhere near a bar shows a tooltip beside it with the date and time, the status, the duration and the size of the call, and clicking a bar selects its call in the list (#38).
- Calls tab: the counts next to the status and reason checkboxes are those of the period shown, so they match the summary line after zooming, and the note about calls without a duration shows only when such a call is shown (#38).

## [1.20.0] - 2026-11-15

### Added

- gRPC: **Import roots** on a request, and a **Protobuf** tab in folder and collection settings, resolve `.proto` imports by their full path from folders on disk, like `protoc -I` or `grpcurl -import-path`. Two different files with the same name, such as Envoy's `udpa/annotations/status.proto` and `xds/annotations/v3/status.proto`, now work together. A request's roots come first, then its nearest folder's outward, then the collection's. In a folder workspace roots are relative to the workspace and read only once it is trusted; in the desktop app without a folder workspace they are absolute or `~/` paths; the CLI reads them with `--allow-files`. The web app does not read local roots (#37).
- gRPC: in the web app, **Add folder** in the **Protobuf** tab of collection and folder settings saves a copy of a folder's `.proto` files with their relative paths, so imports resolve without server reflection. Every gRPC request under that folder compiles against the copy, nearest folder first; files picked on the request come first. **Re-upload folder** refreshes the copy and **Remove uploaded copy** drops it. The copy is kept in backups and exports, and its total size is capped like attachments (3 MB). A missing import now ends with a hint on how to provide it (#37).
- gRPC: **Add folder** next to **Add .proto files** on a request adds a whole folder of `.proto` files to that request, in the desktop and the web app. The files keep their relative paths, so imports resolve by their full path without reflection or collection settings, and two same-named files in different subfolders stay apart. They share the 200-file and size budget of the other `.proto` files of the request (#37).

### Security

- Gostman is built with Go 1.26 and Wails 2.17, which brings patched versions of `golang.org/x/crypto`, `golang.org/x/net`, `golang.org/x/image` and gRPC. The web app is built with Vite 6.

## [1.19.1] - 2026-11-14

### Fixed

- gRPC: a picked `.proto` file under a `google/protobuf/` subfolder, such as Google's `compiler/plugin.proto`, serves its import again instead of clashing with the built-in copy with "symbol already defined". This was a regression in 1.19.0 (#37).
- gRPC-Web: a response cut at the size limit in the middle of a frame or a base64 group keeps the complete messages and shows as truncated, instead of a network error or `2 UNKNOWN` (#40).

## [1.19.0] - 2026-11-14

### Added

- The response panel has a **Calls** tab, the last one, with the calls of the request in the active tab: a one-line summary (count, share of 2xx or 3xx, median, p95, slowest, average size), the chart with its filters, and a table of the latest 200 calls with **Show more**. Its name carries the number of calls (99+ above 99), **No calls match** offers **Clear filters**, and a request opened from History shows its calls before it is sent again (#38).
- The chart of the calls works from the keyboard: one Tab stop, Left and Right arrows (and Home and End) between the calls with the same tooltip as hover, Enter to select the call in the table, Escape to clear. The chart has an accessible summary, and screen readers hear "Showing 12 of 24 calls" when a filter changes (#38).
- A call that got no response keeps why: timed out, connection failed, DNS lookup failed, TLS error, cancelled, blocked by policy or another error. The reason shows in the Calls list, in the tooltip of the chart bar, in the Journal and in the Calls filters (#38).
- **Export CSV** in the Calls tab and in the Journal saves the calls shown as a CSV file with the time, method, address, status, reason for no response, duration and size. The address is redacted like other shown addresses, and a text value that a spreadsheet would run as a formula starts with an apostrophe (#38).
- The History tab has a **Journal**: every send on its own row, newest first, with the time, method, request name, status, reason, duration and size, under sticky day headings that give the date and the number of calls of the day. Search and a new status filter apply to it and it says "N of M calls" while a filter is on (#38).

### Changed

- The History tab opens on the **Journal**; **By request** keeps the list of 1.18.0. The switch sits under the search box and Gostman remembers the choice (#38).
- A History row has one actions button (**…**), also on right-click, with **Open**, **Show calls**, **Copy as cURL** and, set apart at the bottom, **Delete**, so the delete button is no longer next to the chart button. Delete takes effect at once with an **Undo** notice (#38).
- **Show calls** opens the request with its Calls tab selected instead of a chart window, and the summary of the calls is one line that wraps instead of a grid of six figures (#38).

### Fixed

- gRPC: an added `.proto` file now resolves under every import path that ends with its file name, so two files that import the same dependency under different paths (for example `google/api/field_behavior.proto` and `field_behavior.proto`) no longer fail with "could not resolve path" (#37).
- gRPC: an import that would make an added file import itself under another folder (two different files with the same name) is reported with the import and the file, instead of an unclear compile error (#37).
- gRPC: adding a `.proto` file with the name of an earlier one, but other content, now shows a notice that it replaced the earlier file, and the notice stays with the request (#37).
- gRPC: a Connect stream or gRPC-Web response that ends early, has data after its end, has two trailers or comes with an HTTP error is now reported as an error or a non-OK status instead of 0 OK (#40).

## [1.18.0] - 2026-11-13

### Added

- The history keeps every send of a request: its date and time, status, duration and size. A history row shows how many times the request was sent, and **Show calls** opens a bar chart of the calls over time with filters by status class and duration, a From and To interval, drag-to-zoom on the chart, a summary (success rate, median, p95, slowest, average size) and the list of calls (#38).
- Preferences → Requests sets how many requests the history keeps (50 by default, up to 1000) and how many calls it keeps per request (500 by default, up to 10000) (#38).

## [1.17.6] - 2026-11-11

### Fixed

- A prompt answer (`{{?name}}`) reaches the pre-request script for Any and Text variables too, as the text that was entered, in the apps and in `gostman run` (#24).
- `{{$randomFloat(min,max,decimals)}}` with many decimals always gives a value that a Number variable can hold, instead of being refused on some sends (#24).
- The message for `FALSE` and `False` in a True or false variable names the value that was entered (#24).
- Collapse to level N is off when nothing is open beyond that level, also at All levels, for a request saved at All levels and under a filter; pinning a lower level under a filter no longer leaves a Collapse button that does nothing (#21).
- The Variables view explains a missing or invalid value in the words of the form, without names of hidden variables, and marks a field **Required** when a hidden required variable depends on it (#23).

## [1.17.5] - 2026-11-11

### Fixed

- The workspace switcher, the "⋯" button on collection rows and the Move button of a multi-selection now close their menu when you press them again instead of closing and reopening it (#36).

## [1.17.4] - 2026-11-11

### Fixed

- Menu buttons (Explore, Help, the sidebar's Add and views buttons, the response history button and Specs Add) now close their menu when you press them again. Before, the menu closed and opened again straight away (#36).

## [1.17.3] - 2026-11-11

### Fixed

- Dropdowns inside movable windows (Code, Environments, Preferences, Run requests and the others): an option can be chosen with a single click again, and an open list closes when you start moving or resizing the window instead of staying behind. Menus and popovers now close on the first press outside them, also when that press starts a drag (#36).

## [1.17.2] - 2026-11-10

### Added

- Response: a **Request body** tab next to Timeline shows the body exactly as it was sent, with variables and generated values (random values, UUIDs, encoders) filled in, its type and size, **Copy** and **Save to file**. Bodies over 1 MB are cut off and cannot be saved, binary bodies are saved but not shown as text, and uploads streamed from disk have no tab. The tab is on in the app, the web app and the relay, and off for the CLI and agent sessions (#36).

## [1.17.1] - 2026-11-10

### Added

- Variables: **Open in editor** on every variable value field opens the value in the request body editor in its own window, with `{{`, `{{$` and `faker.` completion, Format and validation for JSON, XML or text, so a large test data template is easy to edit. Edits save as you type, and a hidden secret opens only after **Show value** (#36).

### Changed

- XML: broken XML is underlined while you type, in request and SOAP bodies and in the value editor. XML checks and Format accept `{{placeholders}}` around the document, as tag names and as unquoted attribute values, and Format keeps them as written (#36).

- JSON tree: when Expand all only reopens nodes you closed by hand, the tree stays at its level, Expand all turns off again and the pin is unchanged; after pinning a deeper level under a filter, the full tree no longer offers Collapse to that level when nothing is open beyond it (#21).

- Dialogs: Esc closes one dialog at a time, also while a dialog is still loading.

## [1.17.0] - 2026-11-10

### Added

- Dynamic variables: `{{$uuidV7}}` (and `{{$uuidV4}}`), `{{$date(dd/MM/yyyy)}}` with Unicode date patterns and offsets such as `{{$date(+7d,dd/MM/yyyy)}}`, a pattern on `$isoTimestamp`, `$randomDatePast`, `$randomDateFuture`, `$randomDateRecent`, `$randomDateSoon` and `$randomBirthdate` and on their faker names, `{{$randomFloat(min,max,decimals)}}`, and faker names with arguments such as `{{$faker.number.int(1,10)}}`. Completion lists every argument form. The script `uuid` module has `v7()` (#35).

- Templates and encoding: `{{$base64(name)}}`, `{{$base64Url(name)}}` and `{{$urlEncode(name)}}` encode a variable after its placeholders are filled, so a JSON or XML document with faker values kept in a variable can be sent as base64; `{{$template(path)}}` fills a file the same way (desktop app, and the CLI with `--allow-files`). Environment and collection variables accept multi-line values, and the Code dialog shows the filled request body with **Save as file** (#36).

### Changed

- JSON tree: Expand all, Collapse to level and the level list act on the filtered tree while a JSONPath filter is active, so clearing the filter brings back the full tree as you left it, and Expand all is off when nothing is left to open (#21).

- Variables view: a hidden required variable that takes its value from a field stays hidden while that field gives it a value, and when the field is empty the field is marked with what is missing instead of Send doing nothing (#23).

- Typed variables: a `{{?prompt}}` answer reaches the pre-request script as the declared type and is checked in the Values needed dialog, which is no longer pre-filled with the placeholder; True or false says when a value is not lowercase or is empty; a value a pre-request script writes is checked on the same send, in the apps and in `gostman run`. The docs name `bru.getRequestVar` for request variables, as in Bruno (#24).

- Desktop window: a window whose top edge was above its display after the displays were rearranged reopens moved onto that display instead of centred on the main one, and on Linux with X11 a window larger than its display after a resolution change is placed on that display instead of partly beside it (#34).

## [1.16.1] - 2026-11-10

### Added

- Self-hosting: `gostman serve --dir <dist-web>` runs the web app and its request proxy on your own server with the same headers as gostman.com; `--allow-private` lets it reach internal APIs. It answers only to `localhost`, IP addresses and the names given with `--host`, so a website that points its own domain at your server (DNS rebinding) cannot use its proxy. Each release publishes it as the Docker image `ghcr.io/kunalgoesbyken/gostman-web` (`docker run -p 8080:8080 ghcr.io/kunalgoesbyken/gostman-web`), built from `Dockerfile.web`. The [self-hosting guide](docs/self-hosting.md) compares Docker, `gostman serve`, your own Vercel project and the local relay.

### Changed

- Site: the AI agents page and the features page are shorter and easier to scan: a centred hero with an example agent session, the two setup commands, six things an agent can do and four safety rules; the features page leads with six highlights followed by every feature as a compact list by group. Command blocks on these pages have a copy button, and items sit on the page without card boxes.

## [1.16.0] - 2026-11-09

### Added

- Coding agents: `save_request` and `set_variables` refuse to write over a request or environment that changed since the agent read it, and say which session changed it and when. `get_request`, `list_environments`, `save_request` and `set_variables` return a `revision` (scrambled with a key only that server process holds), and `save_request` and `set_variables` accept it as an argument for clients that keep no session.
- Coding agents: every agent write is appended to `.gostman/changes.jsonl` (kept out of Git by the `.gitignore` that `gostman init` writes). The `changes` tool and `gostman changes [--since 5m] [--mine --session NAME] [--json]` read it. Name a session with `gostman mcp --session NAME` or `GOSTMAN_SESSION`.
- Site: a page for coding agents at `/ai-agents` (connect steps, tools, safety rules, limits, the command line) and a features page at `/features` that lists every feature by group with a link to its documentation, linked from the header, the footer and the landing page.

### Changed

- The environments button, Network and Preferences no longer share cog and slider icons: environments use the layers icon, Network the wifi icon and Preferences the cog.
- Web version: the welcome screen says that requests go through the hosted relay at gostman.com and what it keeps, and the relay setting in Preferences, Privacy describes it in the same words, including the host's standard request logs.

## [1.15.4] - 2026-11-09

### Changed

- JSON responses: picking the level that is already selected resets the tree to it, a change of **Expand JSON responses** in Settings starts the tree over for the latest and earlier responses of the request, the pin is off whenever the tree shows the level the request opens at (App default included), nodes opened by hand in the full tree survive a JSONPath filter, the filter is kept per tab, and responses with nothing to expand show no tree controls (#21).
- Variables view: an empty field is sent empty, a session value with the same name no longer replaces it, and an empty required field is always marked. A value that Required checks is the one that would be sent, so a reference without a value counts as empty, for every type and for hidden variables too. A typed value that an author's change replaced does not come back when the author changes it back (#23).
- Typed request variables: the type applies to the value that is used, so a session value, a `--var` or a data file row that replaces a typed variable reaches scripts as that type and has to fit it, in the apps and in `gostman run`. Dynamic variables such as `{{$randomInt}}` and `{{$timestamp}}` are filled in before the type is checked, once for the script and the request. Required behaves the same for every type, True or false accepts only `true` and `false`, and spaces around a Number, Whole number, True or false or choice are refused instead of being sent next to a trimmed value for scripts (#24).

### Fixed

- Desktop app on Linux (X11): the window reopens on the display it was on and at its position, also with a display to the left of the main one; a window closed while maximised keeps the position it was moved to, and restoring after a maximised start returns to that size and position. Thanks to @nxcc (#34).
- Site: the navbar and the web app's environment picker fit phones down to 320 px.

## [1.15.3] - 2026-11-07

### Changed

- Typing in the command palette and in the body editor responds about three times as fast in large collections. A search lists the 24 best-matching commands.

### Fixed

- XLSX data files: a cell beyond column XFD, or a workbook with more than about four million cells, is refused with a message instead of exhausting memory. Thanks to @saromanov (#33).

## [1.15.2] - 2026-11-07

### Changed

- Switching tabs, typing in the address bar, opening the command palette and searching in it respond about twice as fast in large collections, and saving after a folder toggle or a send no longer holds up the click.
- Pasting a curl command: the documentation lists the browser copies, program names and method rules it reads.
- Variables view: a request is sent with exactly what the full editor would send. A value is sent as typed, an empty field leaves a session value in place, a hidden variable shows up in the form only when it needs a value, and a bad value marks its field instead of sending.
- Typed request variables: a Number value follows the JSON number grammar (`1.50` and `2e3` are sent as typed, `007` and `1,5` are refused), integers too large to keep exactly are refused rather than rounded, and an empty optional Number, Whole number or JSON variable gives scripts `null`.
- JSON responses: the tree keeps its depth and the folders you opened or closed per response, through search, Raw and Pretty, and tab switches; the toggle reads **Collapse to level N**.
- The VS Code extension (0.3.0) finds collections at any depth and in multi-root workspaces, keeps an environment per collection, lists requests in its own Requests view and shows responses in the Gostman look.
- The documentation shows more of the app: clips of a first request, of the Explore features search and of a collection run, a tour of the Tools menu, and terminal screenshots of `gostman run`, `flow run`, `scan` and `mcp` on the command line, CI, tutorial and coding agent pages.
- The AlternativeTo badge is back in the site footer.

### Fixed

- Curl import: bundled short flags such as `-sX GET` and `-LfX` are read one letter at a time, every curl option that takes a value is known, and the URL no longer picks up the method.
- Curl import: Chrome and Firefox **Copy as cURL** for Windows (cmd), `curl.exe` and paths to curl are read, `$'...'` strings decode every escape, and `-d ''` sends a POST.
- Curl import errors are translated.
- Translations: every language has every message, including the namespaces added since the languages were seeded.

## [1.15.1] - 2026-11-04

### Changed

- Desktop updates install only when the release's checksums carry a valid signature from the Gostman release key, so a changed release cannot pass a changed download.
- Flows: a Parallel step starts its branches from runtimes prepared ahead, and the command line prints each branch's lines together instead of interleaved.

### Fixed

- Flows: starting values can use flow variables declared below them; values that refer to each other are reported.
- Flows: large numbers in JSON bodies, and in Number and JSON variables put into them, keep every digit.
- Flows: saving a flow writes a blank condition as `expression: ""` again, as earlier versions did.

## [1.15.0] - 2026-11-04

### Added

- The desktop app updates itself: **Update Gostman** in the status bar downloads the new version, checks it against the release's SHA-256 checksums and installs it on restart. Preferences, Updates has the version and Check now; **Check for new versions** and **Install updates automatically** are on by default and can be switched off there. Copies installed with Scoop, Homebrew or a Linux package keep updating through their package manager.
- Flows: a **Parallel** step sends requests and runs flows at the same time and goes on when its **Done when** condition holds (each branch is `passed`, `failed`, `cancelled` or `running`, with `.status` and `.ms`), or stops the branches still running after a time limit.
- Flows: conditions of **If**, **Switch**, **Repeat** and **Parallel** take nested groups that match all or any, four levels deep, with the whole condition written out under them and on the card.
- Flows: typed flow variables (text, number, true or false, JSON) that live for one run, inputs given by a **Run flow** step, `--var` or the environment, required inputs, and outputs a flow gives back. The **Run** tab shows them while the flow runs, and the JSON report has `flow.variables` and `flow.outputs`.
- Flows: the request picker groups requests by collection and can be moved and resized; the sections of the step panel and the flow settings fold away.

## [1.11.4] - 2026-11-03

### Changed

- The green status dots are gone: the WebSocket toolbar shows its state as text, and monitors show a check or cross for the last run.

### Fixed

- Typing no longer re-renders the header, status bar and notices.

## [1.11.3] - 2026-11-03

### Added

- The Problems panel under the spec editor can be resized by dragging its top edge or with the arrow keys; double-click resets it.
- The spec viewer, spec diff, Git, response compare, AI, examples, schema, secrets and other large dialogs can be moved and resized like Preferences, with a grab cursor on the title bar.

### Fixed

- **Get the desktop app** downloads the installer for your system directly instead of opening GitHub.
- The browser tab icon is a vector, so it stays sharp on high-DPI screens.
- Opening and closing the sidebar no longer re-renders the whole workspace, and expanding folders no longer rewrites the stored workspace on every click.

## [1.11.2] - 2026-11-03

### Fixed

- Hovering a {{variable}} in the URL bar no longer shows the browser tooltip over the variable info box.
- The header logo is drawn as a vector, so its ring stays crisp on Linux.

## [1.11.1] - 2026-11-02

### Added

- Watch a linked spec: the folder menu has **Watch this spec**. When the spec file changes on disk (desktop), or the spec at an address has changed when you return to the window (at most every 10 minutes, also on the web), a notice offers **Review**, which opens **Spec updates**. Nothing is applied until you choose it.

## [1.11.0] - 2026-11-02

### Added

- API design: write an OpenAPI spec in Gostman before the backend exists. The **Specs** tab of the sidebar lists your specs; each opens with a YAML or JSON editor beside the documentation. The editor suggests OpenAPI keywords, values and `$ref` targets, marks lint findings and syntax errors on their lines, lists them in a Problems panel, and moves between the editor and the operations and models of the documentation. Start from a template, a file or an address. A spec is the file `specs/<name>.yaml` or `.json` in a workspace folder, and is kept with your other data in the app and the browser. The toolbar generates and updates requests, starts the mock server (desktop), checks responses against the spec and compares versions, and the same file works with `gostman lint`, `mock --openapi`, `run --contract`, `fuzz` and `diff`.

### Changed

- The website footer and the About dialog have a heart icon that links to GitHub Sponsors, and the docs say sponsorship goes toward code-signing certificates.
- Static explanations in settings, environments, secrets, trash, monitors, capture, gRPC, MCP, GraphQL and body panels are now an info icon beside the section they explain instead of a full row; warnings, errors, empty states and trust banners stay as rows.

## [1.10.2] - 2026-11-02

### Fixed

- The status-bar resize grip also shows when the window uses the system title bar (Windows and Linux), so there is always a visible place to resize from.

## [1.10.1] - 2026-11-02

### Fixed

- On Windows the frameless window shows resize cursors on every edge and corner again and can be resized from them. The desktop status bar also has a resize grip in its right corner.
- Searching the sidebar highlights the matching text in request tags, and tags that match are listed first on the row.
- Opening a request again, after closing its tab or from the sidebar, shows its latest response until a new one replaces it. The responses are kept in memory only, up to 50 requests, and are dropped when you leave a workspace or delete all data.
- The default timeout in Preferences accepts input from the numeric keypad and drops anything that is not a digit.

### Changed

- Preferences: text size, the interface and code fonts, the editor font size and line wrapping are on one page, Fonts. Text size says how it combines with the window zoom.

### Added

- History can be filtered by date range, folder and tag, and grouped by day.
- The Export format picker and the import list show the logos of the tools they name, and What's new uses a newspaper icon.

## [1.10.0] - 2026-11-02

### Added

- A [VS Code extension](docs/vscode.md) that runs collections, folders and flows, sends a saved request, lints an OpenAPI spec and scans for secrets through the Gostman CLI. The landing page now shows it next to the MCP server for coding agents.
- Inline AI suggestions in the pre-request and post-response script editors: opt-in in the AI settings, sent only after a pause, with variable names but never values, and accepted with Tab; see [Inline suggestions](docs/ai.md#inline-suggestions).
- NATS requests: request and reply, publish, or wait for one message on a subject, over the plain text protocol, in the desktop app; see [NATS](docs/protocols.md#nats).
- The importers read Firecamp collection exports; see [Other tools](docs/import-export-and-specs.md#other-tools).
- `gostman fuzz <spec> --base-url <url>` sends schema-derived valid, boundary and invalid inputs for every operation of an OpenAPI or Swagger document, with `--seed`, `--max` and `--per-operation`, and reports 5xx answers, timeouts and contract violations; see [Fuzzing from an OpenAPI spec](docs/cli.md#fuzzing-from-an-openapi-spec).
- A mock rule can answer with the row of a CSV, JSON or XLSX data file that matches a path parameter, query value, header or body field, with `{{row.column}}` in the body; see [Data file rules](docs/workspaces-and-mock.md#data-file-rules).

## [1.9.0] - 2026-11-02

### Added

#### Monitoring and history

- `gostman run --every <duration>` repeats a run on an interval, with `--times`, `--until-fail`, `--record` and `--no-record`; see [Scheduled runs](docs/cli.md#scheduled-runs).
- `gostman history` lists the saved runs with the pass rate, each request's failures and its 50th and 95th percentile duration; see [Scheduled runs](docs/cli.md#scheduled-runs).
- `--notify`, `--notify-env` and `--notify-on` post a JSON summary of a run to a webhook address, for example Slack or Microsoft Teams; see [Scheduled runs](docs/cli.md#scheduled-runs).
- The Monitors dialog (Tools menu, desktop and web) schedules a run, keeps its history with a trend chart and can notify when a run starts failing and when it passes again; see [Monitors](docs/runner-load-and-scan.md#monitors).
- The Run requests dialog can save a run as a monitor, choose an HTML, JUnit or JSON report and copy the matching terminal command for POSIX shells or PowerShell; see [Run requests](docs/runner-load-and-scan.md#run-requests).

#### Testing

- The "matches snapshot" check compares a response body or headers with a stored copy, with ignored JSONPaths and order-insensitive arrays; `gostman run --update-snapshots` rewrites the stored values; see [Checks](docs/requests-and-responses.md#checks).
- `gostman negative` and the Negative tests dialog send altered copies of saved requests and report answers that look wrong; see [Negative tests](docs/cli.md#negative-tests).
- `gostman run --contract --coverage` lists the OpenAPI operations a run did not reach, and `--min-coverage` fails the run below a percentage; see [OpenAPI coverage](docs/runner-load-and-scan.md#openapi-coverage).
- Load tests accept threshold expressions and staged ramps, and the Load test dialog shows pass or fail; see [Threshold expressions](docs/runner-load-and-scan.md#threshold-expressions).
- Data files for the runner can be XLSX workbooks as well as CSV and JSON; see [Data files](docs/runner-load-and-scan.md#data-files).
- A `packages/` folder in a trusted workspace feeds `require` and `pm.require`, and `pm.vault` reads and writes secret environment variables; see [Packages and the vault](docs/scripting-and-settings.md#packages-and-the-vault).
- `gostman diff <old> <new>` and the Compare API specs dialog list breaking changes between two OpenAPI specs, and the spec viewer keeps the last synced spec so changes can be reviewed before applying; see [Comparing two OpenAPI specs](docs/cli.md#comparing-two-openapi-specs).
- `gostman init --ci github|gitlab|azure|circleci|bitbucket` writes a starter pipeline, and pre-commit hook and Makefile recipes are documented; see [Starter pipelines and pre-commit](docs/ci.md#starter-pipelines-and-pre-commit).

#### Capture and mock

- Capture has rules that edit headers and bodies, answer a call locally, inject a failure or hold it, and held calls that you edit, release or drop; `gostman capture --rules <file>` applies a rules file; see [Capture rules](docs/workspaces-and-mock.md#capture-rules).
- The Capture dialog exports calls as HAR and can turn a call into a mock rule or compare two calls; see [Calls, rules and held calls](docs/workspaces-and-mock.md#calls-rules-and-held-calls).
- A tab's kept responses export as HAR, with credentials masked; see [Earlier responses and comparing](docs/requests-and-responses.md#earlier-responses-and-comparing).

#### Git, docs and notes

- The Git panel shows a field-level diff of requests, compares versions and draws a commit graph; see [Changes](docs/collections-and-git.md#changes) and [History](docs/collections-and-git.md#history).
- The Remotes tab can create a GitHub repository from a workspace; see [Remotes](docs/collections-and-git.md#remotes).
- AI can suggest a commit message and generate mock examples; see [What AI can do](docs/ai.md#what-ai-can-do).
- `gostman docs --versions` builds one page per Git tag, and `--logo` and `--accent` brand the page; see [Generated documentation](docs/cli.md#generated-documentation).
- Requests and folders carry notes saved in their files, so teammates review them in Git; see [Notes](docs/requests-and-responses.md#notes).
- A Recently deleted list restores requests and folders you removed; see [Recently deleted](docs/collections-and-git.md#recently-deleted).

#### Protocols and engine

- SignalR connects through negotiation over WebSocket and invokes hub methods; see [SignalR](docs/protocols.md#signalr).
- Raw TCP and UDP requests send text or hex and read the reply, in the desktop app and trusted folders only; see [TCP and UDP](docs/protocols.md#tcp-and-udp).
- SOAP requests can sign with WS-Security; see [WS-Security](docs/protocols.md#ws-security).
- A JSON-RPC call button adds a JSON-RPC 2.0 call or batch to a JSON body; see [JSON-RPC](docs/protocols.md#json-rpc).
- gRPC requests can use gRPC-Web or Connect, which also works from the web app; see [Transports](docs/protocols.md#transports).
- GraphQL requests can upload files with the multipart request spec; see [File uploads](docs/protocols.md#file-uploads).
- JWT auth signs with PEM or JWK private keys; see [Auth](docs/requests-and-responses.md#auth).
- Each request can choose its HTTP version, and the desktop Network settings accept host overrides and IPv4 or IPv6 only; see [Name resolution](docs/secrets-and-network.md#name-resolution).
- Code generation adds axios, Node http, httpx, OkHttp, RestSharp, Guzzle, HTTPie and wget; see [Code generation](docs/requests-and-responses.md#code-generation).

#### Response viewer and search

- Binary responses open in a hex view, and MessagePack and CBOR decode to JSON; a File body can encode JSON as MessagePack or CBOR; see [Body views](docs/requests-and-responses.md#body-views).
- The timeline shows the certificate chain and a redirect table; see [Timeline](docs/requests-and-responses.md#timeline).
- Search everywhere looks through saved requests, history and open responses; see [Search everywhere](docs/requests-and-responses.md#search-everywhere).
- Variable dependencies draws which requests set and read each variable; see [Variable dependencies](docs/requests-and-responses.md#variable-dependencies).
- Show response beside opens another tab's latest response in a second pane; see [Context menu](docs/collections-and-git.md#context-menu).

#### Import and migration

- Importers read Hoppscotch, Thunder Client, HTTPie, Hurl, RAML and API Blueprint files, and Hurl is an export format; see [Other tools](docs/import-export-and-specs.md#other-tools).

#### Navigation and onboarding

- A protocol list before the method picks HTTP, GraphQL, gRPC, WebSocket, Server-Sent Events, Socket.IO, MQTT, SOAP, MCP, SignalR, TCP or UDP; see [The request bar](docs/requests-and-responses.md#the-request-bar).
- The Tools menu groups the dialogs, and Explore features searches the feature catalog, offers a Try it action for each feature and lists What's new; see [Getting started](docs/getting-started.md).
- A four-step tour on first run can be skipped; see [Getting started](docs/getting-started.md).

### Changed

- TCP and UDP moved from the method list to the protocol list, and the method list shows only the methods that apply to the chosen protocol.
- The sidebar tabs carry labels and an add menu, and the status bar shows status only.
- The terminal command in the Run requests dialog is shown for POSIX shells and PowerShell, and it is left out when a folder or data file name holds a control character, a double quote or a trailing backslash.

### Security

- Redaction fails closed: monitor history, notifications and saved runs are cleaned with the run's own redactor and with every variable value, and output that cannot be cleaned is withheld; see [Scheduled runs](docs/cli.md#scheduled-runs).
- Snapshot checks mask credentials and ignored values and fail on known secrets.
- Capture rules from a workspace need folder trust, and the command line reads only the rules file it is given; see [Capture rules](docs/workspaces-and-mock.md#capture-rules).
- Text from imported specs is cleaned before it reaches a terminal.
- MessagePack and CBOR decoding runs in a worker with depth, length and size limits, and the OpenAPI diff bounds its work, changes and time and fails closed when a comparison is incomplete.
- Generated code snippets and command lines quote option values for the target shell, so a request name cannot add options or commands.
- Raw TCP and UDP requests are refused by the web app, the hosted proxy, the command line and agent sessions, and an import that carries them asks first; see [TCP and UDP](docs/protocols.md#tcp-and-udp).
