# Preferences, shortcuts and the command palette

This page covers the command palette and its commands, the Preferences window, the Keyboard shortcuts dialog and how to change a shortcut, moving around the app with the keyboard alone, the themes, colours and fonts, and the About dialog. Throughout, Ctrl means Command on macOS, except in Ctrl+Tab, Ctrl+Shift+Tab and Ctrl+Space, which use Control there too.

## Command palette

The command palette runs most actions in Gostman from the keyboard.

![The command palette filtered by run, listing Run requests and other matching commands, saved requests and history entries](../screenshots/command-palette.webp)

Open it with Ctrl+K, or with the **Commands** button in the header (shown on wide windows). Type to filter, use the up and down arrows to move, press Enter to run the highlighted row and Esc to close it. Each row shows a command's name and its shortcut, and the line at the bottom of the palette says what the highlighted row does. **Keyboard shortcuts** at the bottom right opens the Keyboard shortcuts dialog.

- Typing searches command names first, then their descriptions and keywords, word by word, so `postman monitor` or `snapshot` finds the feature that does it. It also finds saved requests by name, folder, method or URL, and history entries.
- Every feature in the [feature list](#explore-features) is also a palette entry. In the web app the palette and the Tools menu leave out features that only exist in the desktop app. Searching for one, for example `mock server`, shows one **Desktop app features** row that opens **Explore features** with your search filled in, where each of them carries a **Desktop app** label and says what it does. A feature that lives in Preferences, such as **Themes and colours**, **Languages**, **Backups**, **Basic interface**, **Vim keys in the editors** or **Inline script suggestions**, opens Preferences on the section that holds it. A **New** tag marks features added since you last opened **What's new**.
- Before you type, commands are grouped under **Request**, **Features**, **AI**, **Tabs and view**, **Collections**, **Workspaces and environments** and **App**. Once you type, results are grouped under **Commands**, **Requests** and **History**. Selecting a request or a history entry opens it in a tab.
- Ctrl+P (**Go to request or history**) opens the palette in a mode that lists requests and history only, with the search box reading `Go to a request or history entry`.
- The palette shows the current shortcut next to a command that has one, including any you changed.

### Commands

| Command | What it does | Shortcut |
| --- | --- | --- |
| **Send request** | Send the request in the current tab | Ctrl+Enter |
| **Cancel request** | Stop the request that is being sent | Esc |
| **New request** | Open a new empty tab | Ctrl+N (Alt+N on the web) |
| **Save request** | Save the request in the current tab | Ctrl+S |
| **Save all** | Save every open tab that is already in the collection; see [Save all](collections-and-git.md#save-all) | Ctrl+Shift+S |
| **Duplicate request** | Save a copy of the current request | |
| **Copy request** | Copy the saved request to paste it into a folder | |
| **Paste request** | Paste the copied request or folder next to the current request | |
| **Generate code** | Show the current request as code | |
| **AI: new request from a description** | Draft a request, shown as a preview you accept | Ctrl+Shift+U |
| **AI: generate checks** | Propose checks for the last response | |
| **AI: write a script** | Propose a pre-request or post-response script | |
| **AI: explain the response** | Explain a failure and suggest a fix | Ctrl+Shift+X |
| **AI: document this request** | Propose a description for the request | |
| **AI: ask about the collection** | Find requests by describing them | |
| **AI: requests from an API description** | Turn an API description into requests; OpenAPI documents use the built-in importer | |
| **Close tab** | Close the current tab | Ctrl+W (Alt+W on the web) |
| **Close other tabs** | Keep only the current tab | Alt+Shift+W |
| **Close saved tabs** | Close every tab without unsaved changes | Alt+Shift+S |
| **Keep preview tab open** | Turn the preview tab into a regular tab | Alt+Shift+K |
| **Reopen closed tab** | Bring back the tab you closed last | Ctrl+Shift+T |
| **Toggle sidebar** | Show or hide collections and history; the button at the left of the header does the same | Ctrl+B |
| **Keyboard shortcuts** | See every shortcut | Ctrl+/ |
| **New folder** | Create a folder at the top level | |
| **Collapse all folders** | Close every folder in the sidebar | |
| **Run requests** | Run the whole collection or one folder, with its checks and scripts | |
| **Collection settings** | Headers, auth, variables and scripts of the current request's collection; see [Folder and collection settings](folder-settings.md) | |
| **Settings for all collections** | Headers, auth, variables and scripts that apply to every collection; only in the app's own storage | |
| **Request examples** | See the saved responses of the current request | |
| **Mock server** | Serve saved examples on a local port | |
| **Capture traffic** | Forward an app's calls to its API and save them as requests | |
| **Manage environments** | Create environments and edit their variables, collection variables and globals | |
| **Manage cookies** | See and delete stored cookies | |
| **Scan for secrets** | Find credentials typed into requests before you share or commit them | |
| **Preferences** | Theme, colours, fonts, text size, editor, layout and defaults | Ctrl+, (desktop app) |
| **Network settings** | Proxy and certificates | |
| **Import data** | Import Postman, Insomnia, Bruno, OpenAPI, HAR and other files | |
| **OpenAPI linter** | Check the active API spec, or the latest imported one, for problems | |
| **Export data** | Export collections and environments | |
| **Share collection** | Create an encrypted link or file, no account needed | |
| **AI settings** | Turn AI on or off, provider, model and key; opens the AI section of Preferences | |
| **Clear history** | Delete every history entry | |
| **Show welcome** | Getting started steps, imports and shortcuts | |
| **About Gostman** | Version, links and diagnostics | |
| **Delete all data** | See what is deleted and what is kept, then confirm; see [Data](#data) | |

With no search text, the palette lists commands in this order: the request commands first, then **Load test this request** and the AI commands when they are available, the rest, the workspace and environment commands, and **Delete all data** last. The AI commands appear only while AI is on. The shortcuts above are the defaults on the desktop app. The web version uses different keys for some of them; see [Default shortcuts](#default-shortcuts). The AI commands are described in [AI features](ai.md). **Run requests**, **Load test this request** and **Scan for secrets** are described in [Running, load testing and scanning](runner-load-and-scan.md). **Manage cookies** and **Network settings** are described in [Secrets and network settings](secrets-and-network.md).

Some commands appear only when they apply:

- **Load test this request** (description: `Send the current request many times at once and measure latency`) appears when load testing is available, which is not the case in the web version.
- **Install app** (`Add Gostman to this device and open it in its own window`) appears when the browser can install Gostman as an app.
- **Switch workspace** (`Choose another folder, pinned or recent`), **Open folder** and **Open workspace: ...** for each other known folder appear when folder workspaces are available. **Switch workspace** has the shortcut Ctrl+Shift+O.
- **Switch environment: ...** appears once for each environment that is not the active one.

## Preferences

Open **Preferences** with the gear button in the header, with Ctrl+, in the desktop app, from the command palette or with **Preferences** in the status bar. Changes apply as soon as you make them. They are saved on this device, in local storage under `gostman.preferences`.

![The Preferences window open on its Theme section, with the theme, contrast, accent colour and the eight palettes, over the app](../screenshots/preferences.webp)

Preferences is a window you can move and resize inside the app. Its sections, in order, are Appearance, Theme, Fonts, Requests, Language, AI, Privacy and Data. Pick one on the left; Preferences opens on Appearance the first time and on the last section you used after that. Run requests, Collection settings, Network, Mock server, Capture, Cookies, Environments, Load test, Scan and Import, Export and Share are windows of the same kind.

![Resizing the sidebar by dragging its edge, hiding and showing it from the header, then moving and resizing the Preferences window and trying a palette](../screenshots/window-tour.webp)

- Drag the title bar to move it, and drag an edge or a corner to resize it. It always stays inside the app.
- With the keyboard, focus the grip at the left of the title (**Move window**): the arrow keys move the window and Shift with the arrow keys resizes it.
- Double-click the title bar, or press Home on the grip, to restore the default size and position.
- Size and position are remembered, per window. On a phone every window fills the screen instead.
- Esc closes it, and with several windows open it closes only the one on top. Clicking outside does not close it, so you can keep one open beside your work. When a window is made small, its content scrolls.

![The Run requests window being dragged smaller over the request editor, with its list of requests scrolling inside](../screenshots/floating-dialogs.webp)

| Section | Setting | Options | Default |
| --- | --- | --- | --- |
| Appearance | **Text size** | 90%, 100%, 110%, 125% | 100% |
| Appearance | **Interface** | **Basic**, **Full** | **Full**, and **Basic** on a new profile with no data |
| Appearance | **Density** | **Comfortable**, **Compact** | **Comfortable** |
| Appearance | **Response panel** | **Below**, **Right** | **Below** |
| Theme | **Theme** | **System**, **Light**, **Dark** | **System** |
| Theme | **Contrast** | **System**, **Standard**, **More** | **System** |
| Theme | **Accent colour** | **Cyan**, **Blue**, **Violet**, **Pink**, **Graphite** or a custom colour | **Cyan** |
| Theme | **Palette** | **Default**, **Neutral**, **Slate**, **Paper**, **Moss**, **Dusk**, **Ocean**, **Ink** | **Default** |
| Theme | **Custom colours** | A background and a text colour for each part of the window, for light and for dark | None |
| Theme | **Method colours** | A text colour and an optional background for each request method, for light and for dark | None |
| Fonts | **Interface font** | The name of a font installed on this device | Empty, which uses the default |
| Fonts | **Code font** | The name of a font installed on this device | Empty, which uses the default |
| Fonts | **Editor font size** | A whole number of pixels from 10 to 24 | 12 |
| Fonts | **Wrap long lines** | On or off | On |
| Fonts | **Editor keys** | **Default**, **Vim**; see [Vim keys in the code editors](#vim-keys-in-the-code-editors) | **Default** |
| Requests | **Default timeout** | A whole number of seconds from 0 to 3600 | 0 |
| Requests | **No timeout** | On or off | Off |
| Requests | **Requests kept in history** | A whole number from 10 to 10000 | 1000 |
| Requests | **Calls kept per request** | A whole number from 1 to 10000 | 500 |
| Requests | **Save changes to saved requests automatically when I stop typing or switch tabs** | On or off | Off |
| Requests | **Ask before discarding unsaved changes when closing a tab** | On or off | On |
| Language | **Language** | **Same as the system**, **English** and every language that is listed | **Same as the system** |
| AI | **AI** | Consent, on or off, provider, base URL, API key and model; see [AI features](ai.md) | Off |

- **Save changes to saved requests automatically when I stop typing or switch tabs** is off until you turn it on. When it is on, a request that is already in your collection is saved about a second after you stop typing, and when you switch to another tab, with no notice. A request that was never saved, a tab that shows an older call from History, a tab that asks whether to keep your version or the one on disk, a request whose secret was not kept after a restart, and flows and API specs are never saved this way. Nothing is saved while the collection is loading, a workspace folder cannot be reached, or the workspace is restricted. When a save fails, the tab keeps its unsaved dot, the status bar shows **Not saved** with **Retry**, and Gostman tries again. A request that has not changed is not saved, so a workspace file you edited by hand is not rewritten. Gostman takes a few seconds to notice a file that another program changed; if you are typing in that same request during those seconds, your version is the one that is kept. Closing a tab or several tabs first saves what is waiting, so the **Ask before discarding unsaved changes when closing a tab** prompt only appears for what could not be saved.
- **Default timeout** applies to requests that set no timeout of their own. 0 uses the built-in limit of 30 seconds. See [Settings](requests-and-responses.md#settings) for request settings.
- **No timeout** makes every request that sets no timeout of its own wait until the server answers, and greys out **Default timeout**. A request's own timeout, or its own **No timeout**, still wins. In the web app it works with a [local relay](cli.md#local-relay-for-the-web-app) and not with the hosted relay, which ends every request after 30 seconds; with the hosted relay the box is not shown (it stays only when it is already on, with a note, so you can turn it off).
- **Requests kept in history** and **Calls kept per request** limit the [History](requests-and-responses.md#history) tab and the [calls](requests-and-responses.md#calls) of each entry. A lower value applies at the next send. History also keeps to 3 MB of stored entries, and all kept responses together to 128 MB, whichever limit is reached first; the oldest go first.
- A number field only takes effect while the value is a whole number inside the range. Otherwise the field is marked invalid, and it goes back to the saved value when you leave it.
- **Language** starts with **Same as the system**, which follows the browser or operating system language and uses English when that language is not listed. After it come English and the other languages, each by its own name. A language is listed once at least half of the interface is translated; the rest of its text appears in English. Choosing a different language shows **Switch language**, and clicking it reloads Gostman in that language. Open tabs and unsaved drafts are kept, and responses shown in tabs are cleared. Some translations are drafts that native speakers still review. To ask for a language or report a wrong translation, use the link under the list, which opens [issue #15](https://github.com/kunalgoesbyken/gostman/issues/15). Translations are edited on [Weblate](https://hosted.weblate.org/engage/gostman/). See [Translating Gostman](translating.md). The command line, the documentation and exported files stay in English.
- **Use the system title bar** appears in the desktop app on Windows and Linux, under Appearance. It replaces Gostman's own title bar and window buttons with your desktop's, and takes effect the next time Gostman starts. It is saved with the app's data rather than these preferences, so **Reset Appearance** leaves it unchanged. On macOS the system title bar is always used.
- The desktop app remembers the size and position of its window, and whether it was maximised, and restores them the next time it starts. A window that was maximised returns to its previous size and position when you restore it, and a window closed while maximised keeps the position it had before it was maximised, even if you moved it during the session. The window reopens on the display it was on, also when a display lies to the left of or above the main one, and a maximised window reopens maximised on that display. If the saved position is no longer on a connected display, or only a sliver of the window would be visible, the window opens centred on the main display and is kept inside the visible area. Where the window manager decides where windows go, such as Wayland on Linux, only the size and the maximised state are restored, and the window opens on the display the system picks. The saved bounds are kept in `window-state.json` in the app's data folder, outside your preferences, so **Reset to defaults** leaves them unchanged.

At the bottom of the window:

- **Keyboard shortcuts** opens the Keyboard shortcuts dialog over Preferences; closing it returns to Preferences.
- **Reset** (named after the open section, such as **Reset Fonts**) asks first, then restores the settings of that section only, as listed in the table. Appearance includes the sidebar tabs, Theme includes the palette, custom colours and method colours, and Requests includes your name on notes. The button is not shown in AI, Privacy, Updates and Data, which keep their settings outside these preferences. In Language it sets the language back to **Same as the system** and reloads Gostman. Settings that you change where you use them are never reset: the History view, **Show inherited variables**, the place in the tour, your tag colours and your shortcuts (reset those in the Keyboard shortcuts dialog).
- **Done** closes the window.

### Basic and Full interface

**Interface** in Preferences, under Appearance, sets how much of Gostman is on screen. **Full** shows everything. **Basic** keeps the collections tree and History in the sidebar, the address bar, the Params, Headers, Body and Auth tabs, the response, the environment picker, Import and the command palette, and hides the rest: the Flows, Specs and Search tabs of the sidebar, the Tools menu, the Vars, Extract, Checks, Notes and Settings tabs of a request, the Examples button, the Variables view switch, the Load test button, and the Network, Git and Cookies items of the status bar.

- Basic only changes what is shown. Saved requests, the command line, the MCP server and every keyboard shortcut work as before, and the **Sidebar tabs** list in Appearance is kept for Full.
- A request that already uses a hidden tab still shows it: Vars with a variable, Extract with a rule, Checks with a check or a script, Notes with a note, Settings with a changed option, a description, tags, a default view or a JSON depth, and the Examples button with a saved example.
- The command palette and **Explore features** still find and run every feature, with Basic on. Windows such as Mock server, Run requests or Load test open as usual. A feature that needs a tab or a sidebar tab shows just that one until you quit Gostman: running **Add checks** shows the Checks tab, and a search from the sidebar shows the Search tab. A tool that is running stays in the status bar.
- With nothing typed, the palette leaves out the feature commands for Flows, Mock server, Git and the other advanced tools in Basic. Type a name to find them.
- A new profile with no requests, folders, flows, specs or history, and a Welcome page you have not dismissed, starts in Basic. A profile that has data stays in Full. The Welcome page has the same choice, and **Use the Basic interface** and **Use the Full interface** in the palette switch at any time.

### Tool windows

**Mock server**, **Capture**, **Monitors**, **Run requests**, **Load test** and **Negative tests** stay open beside your work. While one is open, the rest of the app keeps working: send requests, switch tabs and edit them, and watch a capture fill up or the mock server's log grow as you go.

- Several can be open at once. Clicking a window brings it to the front.
- Esc closes the window only while it has the focus. The app's keyboard shortcuts work everywhere outside it.
- Opening a window that is already open brings it to the front and keeps what it shows. A run or a load test that is going keeps going. When none is going, **Run folder** on another folder, or **Load test** on another request, sets the window up for that one.
- Closing the window of the mock server, a capture or the monitors leaves them running, and the status bar keeps showing each one. Closing **Run requests**, **Load test** or **Negative tests** stops the run.
- A run keeps the environment each request had when it started, so choosing another environment during a run changes only the requests you send yourself.
- On a phone these windows fill the screen, like every other window.

### Minimized windows and the status bar

The minimize button in a tool window's title bar hides the window and keeps its work going. Every tool window that is open, minimized or still working shows in the status bar:

- The entry shows the tool's name and what it is doing: the mock server's port, the number of captured calls, active monitors, how far a run has got (*5 of 8*), or the requests a load test has sent.
- Green means serving or running. A run, a load test and negative tests fill a thin bar under their entry; work without a known end pulses instead. Amber means Capture is holding requests for you to forward or drop. Red means a request in the run failed, a monitor's last check failed, the load test had errors or negative tests found problems.
- Click an entry to bring its window back; click it again while the window is in front to minimize it.
- The button beside an entry starts or stops the mock server, the capture and the load test, stops a run or negative tests, and pauses or resumes all monitors.
- When a minimized run, load test or negative test finishes, a notice says how it ended, with **Show** to open its window. A notice also appears when a hidden capture starts holding a request.
- **Live** lists the WebSocket connections, Server-Sent Events streams and flow runs that are open in any tab, with **Show** to switch to the tab and a stop button for each. Their tabs carry a small dot: green while open, amber while connecting or reconnecting.
- On a phone, minimizing a window gives the screen back, and the status bar shows the icons only.

### Themes and colours

**Theme** has three options:

- **System** follows the light or dark setting of your operating system and changes with it.
- **Light** and **Dark** always use that appearance.

**Contrast** makes borders, field outlines and secondary text stronger. **System** turns it on when your operating system asks for more contrast, **More** always does, and **Standard** never does.

**Accent colour** sets the colour of buttons, selected tabs, links and focus outlines. Each accent has its own shade for light and dark, chosen so that text in that colour and text on it stay easy to read.

The last swatch, marked with a plus, picks a custom accent. Gostman keeps your colour where it is readable and darkens or lightens it where it is not, so text in the accent colour reaches 4.5:1 against the window. When it changes your colour, a note under **Accent colour** shows the shade used in each mode.

![A custom yellow accent selected, with the note that it is shown as #8f7307 in light mode and #facc15 in dark mode](../screenshots/custom-accent.webp)

**Palette** sets the background and text colours of the whole window. Each palette has a light and a dark version, shown side by side in its preview, and most give the sidebar a slightly different tone.

**Custom colours** set the background and text colour of one part of the window on top of the palette:

![Custom colours with a dark sidebar in the light theme: the sidebar row shows its colours and a contrast of 11.8:1, and the sidebar behind the window has changed](../screenshots/custom-colours.webp)

| Part | Covers |
| --- | --- |
| **Window** | The title bar, the status bar and every part not listed below |
| **Sidebar** | Collections, flows, history and search |
| **Tabs and address bar** | The tab strip and the method, URL and Send row |
| **Request editor** | The request tabs: params, headers, auth and the rest |
| **Body editor** | Request bodies, gRPC messages, MCP arguments and saved examples |
| **Script editor** | Pre-request and post-response scripts |
| **Response** | The response panel |
| **Dialogs** | Every dialog and window, Preferences included |
| **Menus and pop-ups** | Context menus, drop-down lists and the command palette |

- Use **Light** and **Dark** above the table to choose which version you edit. While you edit the version that is not showing, a note says how to see it in place.
- Pick a colour or type it as `#rrggbb`. Only the colours you change are saved; the others follow the palette.
- **Contrast** shows how readable the text is on that background. Below 4.5:1 it turns into a warning.
- Borders, secondary text and highlights of each part are worked out from its two colours, so they stay readable. A dark part in the light theme, or a light part in the dark theme, uses the method, status and syntax colours made for its own background.
- The reset button at the end of a row clears that part; **Reset light colours** or **Reset dark colours** clears them all for that version.

**Method colours** set the colour of each request method (GET, POST, PUT, DELETE, PATCH, HEAD, OPTIONS, QUERY, GRAPHQL, GRPC and MCP) in the sidebar, tabs, history, runner and the method menu of the address bar. Each method has a **Text** colour and a **Background**; with a background, the method is shown as a badge. They work like custom colours: **Light** and **Dark** choose the version you edit, **Contrast** warns below 4.5:1, and the reset buttons clear one method or all of them.

![Method colours with white text on green, amber, blue, red and purple backgrounds for GET, POST, PUT, DELETE and PATCH, each with its contrast ratio](../screenshots/method-colours.webp)

![The same method badges in the sidebar, the open tab and the method menu of the address bar](../screenshots/method-badges.webp)

**Share a theme**: **Copy theme** copies the palette, the accent colour, and every custom and method colour, for both versions, as text. **Import theme** takes such text and applies it. A theme only holds colours; anything else, or a colour not written as `#rrggbb`, is refused.

Theme, contrast and accent also apply to the landing page and the documentation in the same browser, and the palette to the landing page.

![Gostman in the light theme with a request and its JSON response](../screenshots/appearance.webp)

**Text size** scales all text and the spacing around it. **Compact** density makes everything a little smaller again. **Editor font size** is separate and sets the size of the code editors.

The About dialog's diagnostics report the theme setting.

### Fonts

**Interface font** is used for menus, labels and buttons. **Code font** is used for the editors, the address bar, key and value tables and other code. Leave a field empty to use the default fonts, Outfit and JetBrains Mono, which come with Gostman and need no internet connection.

- Type the name of a font installed on your device, for example `Segoe UI`, `Noto Sans JP` or `Fira Code`. The app changes as you type.
- If no installed font has that name, the field is marked and says `Not found on this device, so the default font is used.`
- Select **Suggest installed fonts**, and the font fields then suggest the names of the fonts installed on your device as you type. The up and down arrows move through the list, Enter picks a name and Esc closes the list. The desktop app reads them on Windows, macOS and Linux. In the browser the button appears in Chrome and Edge, which ask for permission first; in other browsers, type the name.

These settings are saved on this device, so the desktop app and each browser keep their own.

### AI

The AI section holds the consent line, the switch to turn AI on, the provider, base URL, API key and model. AI is off until you turn it on here; see [AI features](ai.md). There is no reset button in this section; the button at the bottom of the section forgets these settings and every saved AI key.

### Data

**Where it is saved** says where your collection is kept: in this browser, in the app's data, or in the open workspace folder. In the web version, the collection and the open tabs are in this browser's IndexedDB, and preferences in its local storage; tabs of the same browser share the collection, and each keeps its own open tabs; see [Where your data is kept](getting-started.md#where-your-data-is-kept).

**Backups** lists the automatic copies of your data; see [Backups](#backups) below.

**Export data** opens the Export tab of the import dialog; see [Import, export and specs](import-export-and-specs.md).

**Open Recently deleted** opens the list of deleted requests, folders, environments, flows and specs you can still restore; see [Recently deleted](collections-and-git.md#recently-deleted).

**Delete all data** opens a confirmation that lists exactly what is deleted and what is kept. It warns at the top that the automatic backups are deleted too, so they cannot bring the data back. The delete button stays off until you type the word it asks for; **Export first** opens the export instead. The command palette's **Delete all data** opens the same confirmation.

![The Delete all data confirmation listing what is deleted and what is kept, with a field to type "delete", and Cancel, Export first and Delete all data buttons](../screenshots/delete-all-data.webp)

| | Desktop app | Web version |
| --- | --- | --- |
| Deleted | The collection in the app's data; global variables and every stored secret value, workspace folders' included; history, cookies, OAuth 2.0 tokens and unsaved tabs; secret manager connections and their credentials, AI provider keys and AI settings; the list of recent and trusted folders; proxy, certificate and mock server settings, and captured traffic; automatic backups | Requests, folders, examples and environments; global variables and secret values; history, cookies, OAuth 2.0 tokens and unsaved tabs; AI provider keys and AI settings; automatic backups |
| Kept | Workspace folders and their files, preferences, getting started progress and files you exported | Preferences, getting started progress and files you exported |

Running mock servers, captures and load tests stop first. The app then reloads, starts empty and shows **All data was deleted.** once. When a workspace folder is open, **Export first** exports that folder's collection; switch to **This computer** to export the collection in the app's data.

#### Backups

Gostman copies your data before a new version first touches it and at most once a day, and keeps the last 10 copies. Each row shows when the copy was made, the version that made it and its size.

| | Desktop app | Web version |
| --- | --- | --- |
| What is copied | `gostman.json`, the app's data: the collection saved on this computer, history, cookies, OAuth 2.0 tokens, global variables and network settings | The data this browser keeps for Gostman: requests, folders, environments, history and cookies |
| When | When the app starts, if the newest copy is from another version or older than a day, and then hourly while it runs | When the app opens, on the same rule |
| Where | A `backups` folder next to `gostman.json`, readable by you only. **Open folder** shows it. | In this browser's IndexedDB. Clearing the site data deletes the copies as well, so export now and then. |
| Not copied | Secret values, which are stored apart from it (in the system keychain when there is one), and workspace folders | Preferences |

A copy is made only from a data file that can be read, so a damaged file never replaces a good copy. The last 10 **Automatic** copies and the last 10 **Before a restore** copies are kept apart.

If the app cannot read `gostman.json` at start (a cut-short copy, a cleaner or another program changed it), it keeps the file as it is and shows **Restore the newest good backup** and **Open the data folder** next to **Try again**. Restoring skips damaged copies, keeps the damaged file next to the data as `gostman.json.corrupt-` and the time, and loads the newest copy that reads. A byte order mark at the start of the file, which some editors add, is ignored.

**Restore** asks first and says what is replaced. Before it replaces anything it makes one more copy of the current data, listed as **Before a restore**, so a restore can be undone the same way. Open tabs with unsaved changes keep them; when a request changed under such a tab, the tab offers **Keep my edits** or **Load from disk**.

A workspace folder is plain files, so it is not copied: commit it to Git to keep its history. **Delete all data** deletes the backups as well, because they hold history, cookies and OAuth 2.0 tokens. Export first if you want a copy.

In the web version, when the collection has 50 requests or more and nothing was exported as a **Gostman backup** file for 30 days, the status bar shows **Export a copy**. It opens the export; the × hides it for another 30 days.

### Updates

The desktop app has an **Updates** section; the web version is always current, so it has none. It shows the installed version, when it last looked for a new one and a **Check now** button.

**Check for new versions** is on unless you switch it off. At most once a day, the app reads the latest release from `api.github.com` (through your proxy settings) and, when it is newer, shows it in the status bar. With **Install updates automatically** off, nothing is downloaded until you choose to update.

**Update Gostman**, in the status bar or in this section, downloads the new version from the release on GitHub with a progress bar, and checks it against the `SHA256SUMS` file published with the release, which must carry a valid signature from the Gostman release key built into the app and must be signed for that same version. A download that does not match, or a release without a signed checksum for it, is never installed; the section says why and links to the release page. When it is ready, **Restart to update** asks first, then closes Gostman and opens the new version. Open tabs and unsaved drafts are kept. The × hides the notice until the next version.

**Install updates automatically** is on unless you switch it off; it needs the check, so switching the check off switches it off too. New versions are downloaded and checked in the background, and installed the next time Gostman closes or restarts. The Windows installer needs permission from Windows, so with it Gostman waits for you to choose **Restart now**. Switch it off to decide each time with **Update Gostman**.

| Installed from | How it updates |
| --- | --- |
| Windows installer | Runs the new installer silently into the same folder after Gostman closes; Windows asks for permission. The installer also replaces the `gostman` command in the `cli` folder, moving it aside first when a running `gostman mcp` uses it |
| Windows portable `.exe` or `.zip` | Replaces the file in place, when its folder can be written; a `cli` folder beside it (the zip) gets the new command line too |
| macOS `.app` | Replaces the app with the one in the release's `.zip`, when its folder can be written. A copy opened from the disk image or not yet moved to a folder opens the release page instead |
| Linux AppImage | Replaces the AppImage file |
| Linux `.deb` | **Download** opens the new package on GitHub to install with your package manager |
| Scoop or Homebrew | The section shows the command that updates it: `scoop update gostman` or `brew upgrade --cask gostman` |

**Command line.** When a `gostman` command sits next to the app (the `cli` folder of the Windows installers and the portable zip, or `gostman` beside `gostman-desktop` in the Linux package), the section shows its version under the app's. If it is older than the app, for example because a program kept it open while the installer ran, the row says so, with how to update it, and the status bar shows **Command line is older** until you hide it. A command line you installed another way (`install.sh`, `install.ps1`, Homebrew or Scoop on their own) is not next to the app, so the app neither updates nor checks it. To read the version the app runs `gostman version` once, with a 3 second limit, and ignores any answer that is not a version number. A `gostman` that was replaced while a program still uses it is moved aside as `gostman.exe.old`; Gostman and the installer remove it on a later start.

This section has no reset button; the two switches stay as you set them.

### Privacy

**Telemetry** says what the app sends: nothing about you or your use. [What Gostman connects to](getting-started.md#what-gostman-connects-to) lists every network call each part makes.

**Send requests through** appears in the web version. **Hosted relay** sends requests through `gostman.com/api/proxy`, which cannot reach `localhost` or private addresses. **Local relay on this computer** sends them through `gostman relay` running on your machine, so they reach local and private addresses and nothing passes through a third party. Enter the address the command prints, such as `http://127.0.0.1:4030`, and press **Test**; when nothing answers, it says so and asks you to check that `gostman relay` is running at that address. While the local relay is chosen, a request fails with a message rather than falling back to the hosted relay when the local one does not answer. See [Local relay for the web app](cli.md#local-relay-for-the-web-app).

This section has no reset button; the relay setting stays as you set it.

## Keyboard shortcuts

Open the Keyboard shortcuts dialog with Ctrl+/, with the **Keyboard shortcuts** command, with **Keyboard shortcuts** at the bottom of the palette or with the **Keyboard shortcuts** button in Preferences. It lists every shortcut in four groups: **General**, **Request**, **Tabs** and **Navigation**. Below them, **Moving around** lists the keys that work inside lists, tabs and menus; those cannot be changed.

![The Keyboard shortcuts dialog listing general, request and tab shortcuts, each with buttons to change or remove it](../screenshots/shortcuts.webp)

### Default shortcuts

| Group | Action | Desktop | Web |
| --- | --- | --- | --- |
| General | Command palette | Ctrl+K | Ctrl+K |
| General | Go to request or history | Ctrl+P | Ctrl+P |
| General | Keyboard shortcuts | Ctrl+/ | Ctrl+/ |
| General | Preferences | Ctrl+, | Not available |
| General | AI: new request from a description | Ctrl+Shift+U | Alt+Shift+U |
| General | AI: explain the response | Ctrl+Shift+X | Alt+Shift+X |
| Request | New request | Ctrl+N | Alt+N |
| Request | Save request | Ctrl+S | Ctrl+S |
| Request | Save all | Ctrl+Shift+S | Ctrl+Shift+S |
| Request | Send request | Ctrl+Enter | Ctrl+Enter |
| Request | Cancel request | Esc | Esc |
| Tabs | Close tab | Ctrl+W | Alt+W |
| Tabs | Reopen closed tab | Ctrl+Shift+T | Alt+Shift+T |
| Tabs | Close other tabs | Alt+Shift+W | Alt+Shift+W |
| Tabs | Close saved tabs | Alt+Shift+S | Alt+Shift+S |
| Tabs | Keep preview tab open | Alt+Shift+K | Alt+Shift+K |
| Tabs | Next tab | Ctrl+Tab | Alt+] |
| Tabs | Previous tab | Ctrl+Shift+Tab | Alt+[ |
| Tabs | Go to tab 1 to 9 (9 is the last tab) | Alt+1 to 9 | Alt+1 to 9 |
| Navigation | Toggle sidebar | Ctrl+B | Ctrl+B |
| Navigation | Search the sidebar | Ctrl+Shift+F | Ctrl+Shift+F |
| Navigation | Next pane | F6 | F6 |
| Navigation | Previous pane | Shift+F6 | Shift+F6 |
| Navigation | Go to the URL | Ctrl+L | Ctrl+L |
| Navigation | Switch workspace | Ctrl+Shift+O | Not available |
| Navigation | Next workspace | Ctrl+Shift+] | Not available |
| Navigation | Previous workspace | Ctrl+Shift+[ | Not available |

On macOS the dialog shows the same shortcuts with the symbols for Control, Command, Option and Shift. In the browser, Alt replaces the shortcuts that browsers keep for themselves: Ctrl+W, Ctrl+Shift+T and Ctrl+Tab.

Enter in the address bar also sends the request, unless a variable suggestion is open or an input method is composing text.

Esc cancels the request that is being sent while the focus is in the address bar, the request or the response, or nowhere in particular. It first closes any open list or menu, and it does nothing inside a code editor, where Esc leaves the editor. Ctrl+Enter while a request is being sent does nothing, so a double press never sends twice.

### Change a shortcut

1. Open the Keyboard shortcuts dialog.
2. On the action's row, select the pencil button (**Change the shortcut for** the action).
3. Press the new combination. The row shows the keys as you hold them. Esc cancels.
4. If the combination is free, it is saved at once. The row gets a **Changed** badge.

Other buttons on a row:

- The **X** button (**Remove the shortcut for** the action) clears the shortcut. The row then reads **Not set**.
- The reset button (**Restore the default shortcut for** the action) appears on a changed row and brings back the default.
- **Reset all** at the bottom restores every default. It is disabled when nothing has been changed.

If another action already uses the combination, the dialog says `... is already used by ...` and offers **Replace** or **Cancel**. **Replace** clears the other action's shortcut and assigns the combination to this one.

A combination must include Ctrl, Alt or the command key. A function key can be used alone. These combinations are refused:

- Combinations that edit text in every field, such as Ctrl+C, Ctrl+V, Ctrl+X, Ctrl+A, Ctrl+Z and Ctrl+Y.
- In the browser, combinations that browsers keep for themselves.
- On macOS, combinations the operating system keeps for itself.
- Ctrl and Alt together on Windows and Linux, because many keyboards send that pair for AltGr. The Windows or Super key cannot be used, and Command with Control together is not supported on macOS.
- For **Go to tab 1 to 9**, a combination without a number key. The other tabs use the same modifier.

Your changes are saved with your preferences.

## Move around with the keyboard

Everything in the main window can be reached without a mouse.

![The Keyboard shortcuts dialog showing the navigation shortcuts and the Moving around keys](../screenshots/keyboard-navigation.webp)

### Panes

The window has five panes: the sidebar, the open tabs, the address bar, the request and the response. F6 moves to the next pane and Shift+F6 to the previous one; a pane that is hidden, such as a closed sidebar, is skipped. Each pane remembers where you were, so coming back puts you on the same field, row or tab. The first visit lands on the selected row, tab or the URL field.

Ctrl+L goes straight to the URL field, and Ctrl+Shift+F to the sidebar search. These, too, can be changed in the Keyboard shortcuts dialog. A new request, from the shortcut, the palette or a **+** button, opens with the focus in its URL field.

### Lists, tabs and options

Each list, row of tabs and set of options is one stop for the Tab key, so Tab moves from one group to the next instead of through every item. Inside a group:

| Keys | Where | What they do |
| --- | --- | --- |
| Up Arrow, Down Arrow, Home, End | Collection tree, history, menus | Move to the previous, next, first or last item |
| Page Up, Page Down | Collection tree | Move a screen up or down |
| Left Arrow, Right Arrow, Home, End | Open tabs, the request and response sections, option buttons such as **Theme** | Move to and select the previous, next, first or last tab or option |
| Right Arrow | Collection tree | Open a closed folder, or move to its first item |
| Left Arrow | Collection tree | Close an open folder, or move to the folder that holds the row |
| Enter | Collection tree | Open the request in a tab, or open or close the folder |
| Space | Collection tree | Preview the request, or open or close the folder |
| Start typing | Collection tree | Jump to the next request or folder whose name starts with what you type. Accents and letter case are ignored, and any script works |
| Alt+Up Arrow, Alt+Down Arrow | Collection tree | Move the request or folder up or down |
| Ctrl+X, Ctrl+C, Ctrl+V | Collection tree | Cut, copy or paste the request or folder |
| Ctrl+D | Collection tree | Duplicate the request or folder |
| Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y | Collection tree | Undo or redo the last move, paste or duplicate |
| F2 | Collection tree | Rename the request or folder |
| Delete or Ctrl+Backspace | Collection tree | Delete the request or folder, or all the selected items, after you confirm |
| Shift+Up Arrow, Shift+Down Arrow | Collection tree | Extend the selection |
| Ctrl+Space | Collection tree | Add or remove the focused row from the selection |
| Ctrl+A | Collection tree | Select every visible row |
| Esc | Collection tree | Clear the selection |
| Delete or Ctrl+Backspace | Open tabs | Close the tab |
| Delete or Ctrl+Backspace | History | Delete the entry, or the call in the Journal, with an Undo notice |
| Ctrl+Z | History | Undo the deletions the notice shows |
| Shift+F10 or the Menu key | Collection tree | Show the actions for the request or folder |
| Shift+F10 or the Menu key | History | Show the actions for the entry or the call |
| Down Arrow | Sidebar search fields | Move into the results |
| Ctrl+Space | Address bar, tables and code editors | Suggest variables without typing `{{` first; the word before the caret filters the list |
| Shift+Alt+F | JSON and XML body editor | Format the body, the same as the **Format** button |
| Tab, Shift+Tab | Code editors | Indent or outdent. To leave the editor, press Esc and then Tab or Shift+Tab. In a dialog, Esc inside an editor does not close the dialog |
| Start typing | Drop-down lists such as the method | Pick the next option that starts with what you type |
| Up Arrow, Down Arrow | The bar between the request and the response | Make the response taller or shorter |
| Esc | Menus and dialogs | Close them and go back to where you were. Tab also closes a menu |

Alt+Shift+Left Arrow and Alt+Shift+Right Arrow move the focused tab, and the tree keeps its keys for moving, copying and duplicating rows; see [Move, copy and duplicate](collections-and-git.md#move-copy-and-duplicate).

Closing a dialog or a menu puts you back on the item that opened it. After you delete a row, close a tab or remove a history entry, the focus moves to the next one.

### Vim keys in the code editors

Set **Editor keys** to **Vim** in Preferences, under Fonts, to edit with Vim keys in every code editor: request bodies, scripts, the spec editor, saved examples, gRPC messages, MCP arguments, flow steps, folder settings, variable values and the response comparison. The comparison is read-only, so there you move and search but cannot type. It is off by default, applies at once to editors that are open (their text, cursor and undo history stay as they are) and goes back to the usual keys when you choose **Default**. Vim support is loaded only when you turn it on; the web app then adds it to its offline copy in the background like its other panels. Notes, the GraphQL query box and other plain text fields keep the usual keys.

A strip under each editor shows the mode: NORMAL, INSERT, REPLACE, VISUAL, VISUAL LINE or VISUAL BLOCK. The editors cover the common Vim commands (motions, operators, text objects, counts, registers, marks, `.`, `/` search and `:s`), not all of Vim.

| Keys | In a Vim editor |
| --- | --- |
| `:w` | Saves, the same as Save request (Ctrl+S) |
| `:q` | Closes the tab, the same as Close tab (Ctrl+W), with the same question about unsaved changes |
| Esc | In Insert and Visual mode, and while a command is half typed, goes back to Normal. In Normal mode it passes through, so in a dialog it closes the dialog like anywhere else. Esc then Tab still leaves the editor |
| Tab, Shift+Tab | Indent and outdent, in Normal mode too |
| Ctrl+K, Ctrl+Enter, Ctrl+S and every other shortcut in [Default shortcuts](#default-shortcuts) | Work in the editor as everywhere. They are not available to Vim |

Gostman's own shortcuts win over Vim. On the desktop app the defaults take four keys that Vim also uses: Ctrl+B (page up in Vim), Ctrl+P and Ctrl+N (move up or down a line), and Ctrl+W (delete the word before the cursor in Insert mode). To get a Vim key back, change or remove that shortcut in the Keyboard shortcuts dialog; the editors follow at once, also for a shortcut you changed to another combination. Every other Vim key keeps its Vim meaning, for example Ctrl+V starts a block selection in Normal mode and Ctrl+F scrolls a page instead of opening Find; search with `/`.

Inside a dialog or a tool window the app's shortcuts are off, so Vim keeps all its keys there, and `:w` and `:q` do nothing because the dialog has its own buttons. The names of the modes are translated; the error messages of Vim commands, such as `Not an editor command`, stay in English.

## Explore features

**Explore features** is a searchable list of what Gostman can do. Open it from the **Explore** item at the left of the status bar, from the **Help** menu (the question mark in the header), from **Explore features** in the command palette or from the welcome panel. It is also the sixth step of **Get started**.

- Type in the search box to find a feature by name, by what it does or by the name another tool gives it, for example `snapshot`, `mock`, `newman` or `oasdiff`. The group buttons under the box narrow the list.
- **Try it** opens the feature, or adds a small sample so you can use it at once. The sample collection (four requests to `sample.gostman.test`, one of them with a CBOR response) needs no network access: the app answers those requests from their saved examples. A feature with no **Try it** button has nothing in the app to open (it is a command line feature, for example), or needs the desktop app. **Explore features** is the one place in the web app that lists those, labelled **Desktop app**; opening one from a link or an old shortcut shows a small window with its name that says what needs the desktop app or the command line. **Flows** in the Tools menu opens the Flows list of the sidebar, and shows that tab again if you hid it; **Try it** on Flows in Explore features or What's new adds the sample flow.
- **Learn more** opens the matching page of these docs.
- Empty panels, such as the runner before any request is saved, an empty history or the response area before the first send, show the same **Try it** and **Learn more** buttons. Above the Vars, Extract, Checks and Settings sections of a request, a one-line hint says what the section is for; the **x** hides it for good.

The list, the command palette, the landing page and the comparison table all read one catalogue, so a feature added there shows up in each of them.

## What's new

After an update, the status bar shows **What's new** next to the version number. It opens a list of the features added since the last version you looked at, each with a **Try it** button. **What's new** is also in the **Help** menu, in the command palette, in **About Gostman** and at the bottom of **Explore features**. Closing it clears the **New** tags and the status bar item until the next release. It never opens by itself.

## About

Open **About Gostman** from the command palette, the **Help** menu, or by selecting the version number at the right end of the status bar. The dialog shows:

- the version number;
- a short description: an open source API client for REST, GraphQL, gRPC and WebSocket, with no account and your data on your device;
- links to the **Website**, **Source code**, **Releases** and **Report an issue**.

**Copy diagnostics** copies a short JSON text to the clipboard, and the button then reads **Copied**. It holds the app version, whether you run the desktop or web app, the platform, the language, the theme, whether you are online, and the number of requests, folders and environments. It never includes requests, URLs, variables, tokens or secrets, so you can attach it to a bug report.
