# Collections, tabs and Git

This page covers the sidebar and collection tree, request tabs, the welcome panel, the storage menu (app storage, opened folders, recent folders and trust) and the Git panel. Folder files and the mock server are described in [Folders, mock server and capture](workspaces-and-mock.md).

## Sidebar

The sidebar has two views, **Collections** and **History**. The History tab shows a count of saved entries when there are any.

![Gostman with the storefront-api folder open: folders of requests in the sidebar, a search field, a request and its response](../screenshots/app.webp)

The buttons next to the view tabs are:

| Button | What it does |
| --- | --- |
| Run requests | Opens the collection runner |
| Settings for all collections | Opens the settings that apply to every request; in a folder workspace it is **Collection settings**. See [Folder and collection settings](folder-settings.md) |
| New folder | Creates a folder |
| New request | Creates a request; the tooltip shows its keyboard shortcut |

To hide the sidebar, select the sidebar button at the left of the header, press Ctrl+B, or run **Toggle sidebar** from the command palette. The same button shows it again.

On a window at least 768 pixels wide, the sidebar sits next to the requests and you can change its width:

- Drag its right edge. Dragging it almost closed and letting go hides the sidebar, and the width you had comes back when you show it again.
- Focus the edge (**Resize sidebar**) and use the left and right arrows, or Home and End for the narrowest and widest.
- Double-click the edge to return to the default width.

The width, from 224 to 480 pixels, and whether the sidebar is shown are remembered. The sidebar never takes so much room that the requests get narrower than 480 pixels. On a narrower window it opens over the requests instead, starts hidden and closes when you open a request.

## Collection tree

The tree lists folders and requests. Each request row shows its method and name, and hovering a row shows its URL and tags. Folders can hold other folders. An import moves folders nested deeper than 32 levels to the top level.

Tags show at the right of a row as coloured labels, the first two in full and the rest as **+N**. A folder with a colour shows it on its folder icon. See [Folder colours and tags](#folder-colours-and-tags).

- Click a folder to open or close it. **Collapse all folders**, next to the search field and in the command palette, closes every folder.
- Click a request to open it in a preview tab. Double-click it to keep the tab open.
- An empty folder shows **This folder is empty**.
- An empty collection shows **No requests yet** with **New request** and **Import** buttons, and a **Paste** button when you have copied an item.

### Search

The **Search name, URL or tag** field filters the tree by request name, URL or tag. A request also matches the tags of the folders it is in. When nothing matches, the tree shows **No results**. Drag and drop is switched off while a search is active. Press the Down Arrow in the field to move into the results.

The tree is one stop for the Tab key. Inside it, the arrow keys move between rows, Right Arrow and Left Arrow open and close folders, Enter opens a request in a tab and Space previews it. Typing the start of a name jumps to the next matching request or folder. F2 renames a row, Delete deletes it after you confirm, and Shift+F10 or the Menu key shows its actions. See [Move around with the keyboard](preferences-and-shortcuts.md#move-around-with-the-keyboard) for every key.

### Move, copy and duplicate

You can rearrange the tree in three ways:

- **Drag and drop.** Drag a request or folder onto another row. Dropping on the upper or lower part of a row places the item before or after it. For a folder, dropping in the middle puts the item inside it, the lower part of an open folder puts it first inside, and a closed folder opens after you hold the item over it. Dropping in the empty area of the tree moves the item to the top level. A folder cannot be dropped into itself or into one of its own subfolders.
- **Keyboard.** With a row focused, press Alt+Up Arrow or Alt+Down Arrow to move it, Ctrl+X to cut, Ctrl+C to copy, Ctrl+V to paste and Ctrl+D to duplicate. A cut row is dimmed until you paste it, and pasting moves it instead of copying it. On macOS the Ctrl shortcuts use the Command key.
- **Several at once.** See [Select several items](#select-several-items).
- **Context menu.** Described below.

### Select several items

Hold Ctrl (Command on macOS) and click rows to add or remove them from a selection, or click one row and then Shift+click another to select everything between them. The selected rows are tinted and a bar above the tree shows `3 selected` with **Move to folder…**, **Delete** and **Clear selection**. On a phone, or whenever you have no modifier key, choose **Select** in a row's menu; while a selection exists, tapping rows adds and removes them.

![Four requests selected in the sidebar, the selection bar above the tree and the Move to folder menu listing the folders](../screenshots/multi-select.webp)

- **Move to folder…** lists the folders, as the menu for one item does. The items keep their relative order, are added at the end of the folder and move as one step, so **Undo** (or Ctrl+Z) puts them all back. A folder is never moved into itself or one of its own subfolders; when a selected folder and something inside it are both selected, the folder moves with its contents.
- **Delete** asks first and says how many requests and folders it will delete. When a selected folder holds items you did not select, the question offers two buttons, as for a single folder: **Delete with contents** also deletes those items, and **Delete, keep contents** moves them up one level. Every deleted item goes to [Recently deleted](#recently-deleted), and a message with **Undo** follows.
- Drag one of the selected rows to move the whole selection to the place you drop it.
- With the keyboard: Shift+Up Arrow and Shift+Down Arrow extend the selection, Ctrl+Space toggles the focused row, Ctrl+A selects every visible row, Delete deletes the selection and Esc clears it. The tree announces itself as a multi-select list to screen readers.
- Right-click a selected row to get the same actions for the whole selection.

After a move, paste or duplicate, a notice names the item and offers **Undo**. With a row focused, Ctrl+Z undoes the last of these changes, one at a time, and Ctrl+Shift+Z or Ctrl+Y redoes them.

### Order of requests and folders

Inside each folder, requests and subfolders share one order, as in Postman and Insomnia: a request can sit above, between or below folders, and Alt+Up Arrow or **Move up** steps past a folder the same way it steps past a request. The runner, `gostman run` and an agent's `run_folder` send requests in this order, and the Postman, curl script and HAR exports write it. Imports from Postman, Insomnia and single-file OpenCollection keep the order of the source, and imported top-level items are placed after the ones you already have. Bruno lists folders before requests, so Bruno imports show folders first, and a Bruno export warns about requests that will run later there.

Collections from older versions show folders first, exactly as before, and nothing moves when you open them. The first time you move, copy, duplicate or import something, Gostman numbers every folder's contents in the order they already show, so nothing changes position, and from then on every folder keeps the order you give it. Exports carry this too: a Gostman export from an older version still runs folders first.

The `order` numbers go up in steps of 1000 (1000, 2000, 3000), so a move writes one number into one file: the item takes a number between its new neighbours and nothing else changes. Two people who each move a different item on their own branches merge without a conflict. A folder numbered 1, 2, 3 by an older version keeps working and older versions read the new numbers; the first move that finds no free number between two neighbours renumbers that folder once, in steps of 1000. **Duplicate** and **Sort A to Z** also write only the items that are out of place, and a new request goes after the last one. Two people who each duplicate the same request on two branches create two files with the same name, which Git reports as a conflict in that file; see [Conflicts in a shared folder](#conflicts-in-a-shared-folder).

### Sort A to Z

**Sort A to Z** and **Sort Z to A** put the direct children of a folder in name order, once. They are in a folder's **More** menu (a top-level folder is a collection, so this sorts a collection too) and in the **Sort the top level** button next to the sidebar search for the top level. Subfolders keep their own order; sort each one the same way.

- It is an action, not a view. The new order is written like any move: it is saved with the collection, survives a reload and shows up in Git as changed `order` values. Nothing sorts by itself afterwards, so a request you add or move lands where you put it.
- Folders stay first, then requests, each group by name. Names are compared the way your language sorts them, and numbers count by value, so `Request 2` comes before `Request 10`. Capital letters do not jump ahead of lower case.
- Like a move, it shows a notice with **Undo**, and Ctrl+Z and Ctrl+Shift+Z step through it. An already sorted folder has its entry disabled.
- It works in the app's own storage and in a workspace folder, where the files keep their names and only the `order` in each file changes.

### Link a request in another place

A link shows one request in a second folder or collection, so you keep one definition. The link sends the request's current definition: change the source and every link follows.

1. Right-click the request and choose **Copy as link**.
2. Right-click a folder, or a request in the folder you want, and choose **Paste** (Ctrl+V). The link is added there with the same name; rename it if you like.

A link row has a link icon instead of a method. Clicking it, or choosing **Open source request**, opens the source request in a tab, because that is the one place its definition is edited. A link has no body, headers or scripts of its own; **Rename**, **Move**, **Cut**, **Copy**, **Duplicate** and **Delete** work on the link alone, and **Undo** covers them.

What a link takes from where:

| From the source request | From the folder the link sits in |
| --- | --- |
| Method, address, parameters, headers, body, authentication, options, scripts, checks, extract rules, request variables, examples and tags | Folder and collection settings (inherited authentication, headers and scripts), collection variables, the environment, and the order in the tree |

So a request can run under another collection's base URL and credentials without a copy. The collection runner, monitors, flows, the mock server, `gostman run`, `gostman send`, the dependency graph, the documentation generator and agent tools all send the source's definition under the link's name.

A link must point at a real request. If its source was deleted, or points at another link, or at itself, the link stays in the tree, opening it explains the problem, and a run, a flow step or `gostman run` reports that request as failed with the same message while the rest carry on. Linking a link makes a link to its source, so chains do not form.

Deleting a request that has links asks you first and says how many links point at it. The links stay and report that their source is missing until you restore the request from **Recently deleted** or delete the links. Deleting a folder with **Delete, keep contents** moves its requests up a level, so it never breaks a link. **Delete with contents** deletes the requests too, so the question lists the links, flows and monitors that use them first.

Exports keep your data usable elsewhere. The Gostman backup format keeps links when their source is in the same export; for a single request, a shared folder or a collection that leaves the source outside, the link is written as a full copy of the request. Every other format (Postman, OpenAPI, Markdown, curl, HAR, `.http`, Hurl, Bruno, the documentation page) writes each link as a full copy under the link's name; a link that cannot be resolved is left out and the export says so. Importing a Gostman export brings links back with their new ids; a link whose source is not in the file is left out and reported.

### Context menu

Right-click a row, or use the actions button that appears when you hover it, to open the menu.

For a request:

- **Rename**
- **Tags…**, see [Folder colours and tags](#folder-colours-and-tags)
- **Share request**, which opens the Share tab, see [Sharing and documentation](sharing-and-docs.md)
- **Move up**, **Move down**, **Move to folder**
- **Cut**, **Copy**, **Copy as link**, **Paste**, **Duplicate**
- **Delete**

A link has **Open source request**, **Rename**, the move and copy entries and **Delete**; see [Link a request in another place](#link-a-request-in-another-place).

**Move to folder** lists **Top level** and every folder as a target. The current location and folders that would nest a folder inside itself are disabled.

A folder has, in this order:

- **New request** inside the folder, **Rename**, **Duplicate** and **Run folder**
- **Share folder**, which opens the Share tab, see [Sharing and documentation](sharing-and-docs.md)
- **Export collection**, on a top-level folder only. It opens the Export tab with that collection already chosen
- **Settings**, the folder settings described in [Folder and collection settings](folder-settings.md); on a top-level folder in the app's own storage it is **Collection settings**, because that folder is a collection
- **More**, which holds **New subfolder**, **Monitor**, the variable dependencies, **Negative tests**, **Colour and tags…** (see [Folder colours and tags](#folder-colours-and-tags)), **Sort A to Z** and **Sort Z to A** (see [Sort A to Z](#sort-a-to-z)), the spec entries, and the select, move, cut, copy and paste entries
- **Delete**, always the last entry. An empty folder is deleted after one question. A folder that holds anything asks which of two things to do, and says how many requests and subfolders each choice affects: **Delete with contents** deletes the folder and everything in it at every level, and **Delete, keep contents** deletes only the folder and moves its requests and subfolders up to the parent folder, or to the top level. **Cancel** is the button that has focus, so pressing Enter by mistake deletes nothing. With **Delete with contents**, environments set to that folder or its subfolders and its spec link go with it; with **Delete, keep contents**, those environments move to the parent folder (or become shared when there is none), and the folder's own settings and variables stop applying to what it held. Flows and monitors that use something you delete are named in the question and report it as missing until you restore it. If a delete fails halfway, nothing is left half deleted: the requests are written back and the message says what went wrong.

The spec entries in **More** are **Check for spec updates**, **Browse API spec** and **Check responses against the spec** (or **Stop checking responses against the spec**), only for a folder linked to an OpenAPI spec (**Check for spec updates** only when the spec has an address to sync from); any other folder has **Check responses against a spec…**, which links one. See [Import, export and OpenAPI specs](import-export-and-specs.md)

### Folder colours and tags

**Colour and tags…** on a folder, or **Tags…** on a request, opens a small window:

![The Colour and tags window for the Users folder: orange selected as the folder colour, the WIP tag, and the colour of the WIP tag](../screenshots/colour-and-tags.webp)

- **Folder colour** offers six colours and a custom one (the swatch with a plus), which opens your system's colour picker. Choose the selected colour again to remove it. The colour is saved with the folder, in `folder.yaml` for a folder workspace, so everyone who opens the collection sees it.
- **Tags** adds and removes tags. Type a tag and press Enter, or pick one used elsewhere in the collection. A request's tags can also be edited in its **Settings** tab.
- **Tag colours** sets the colour of each tag. Without a choice, a colour is picked from the tag's name, so a tag looks the same on every computer. A tag you colour keeps that colour everywhere it appears; these choices are kept on this device and survive **Reset to defaults**.

![The sidebar with orange, teal and purple folders, WIP and Billing folder tags, and request tags such as Smoke, Todo and Testing](../screenshots/folder-colours-tags.webp)

Folder tags apply to every request inside the folder, including requests in its subfolders. The sidebar search, the runner's **Only tags** and **Skip tags** filters, and `gostman run --tags` and `--exclude-tags` all treat them as the request's own tags.

## Tabs

Each open request has a tab above the editor. A tab shows the method and the request name, or its URL when the name is empty.

- A tab in italics is a preview tab. Opening another request from the tree replaces it. Editing the request, double-clicking the tab or choosing **Keep tab open** in its menu keeps it.
- A small dot on a tab means the request has unsaved changes. Open tabs, including these drafts, are stored with the app data, so they come back when you restart.
- Click the plus button for a new request tab, or middle-click a tab to close it.
- Drag a tab to reorder it, or press Alt+Shift+Left Arrow or Alt+Shift+Right Arrow with the tab focused.

The tab context menu contains:

| Entry | Effect |
| --- | --- |
| Close | Closes the tab |
| Close other tabs | Closes every other tab |
| Close tabs to the right | Closes the tabs after this one |
| Close saved tabs | Closes tabs without unsaved changes |
| Save all | Saves every tab with unsaved changes that is already in the collection; see [Save all](#save-all) |
| Keep tab open | Only on preview tabs |
| Move left, Move right | Reorders the tab |
| Reveal in collection | Scrolls the tree to the saved request; disabled for a request that is not saved |
| Copy as cURL | Copies the prepared request as a curl command; only HTTP requests can be copied |
| Show response beside | Shows the latest response of that tab in a second pane to the right of the open tab, with its own Body, Headers, Cookies, Timeline and Console views and search, so two responses can be read side by side. Choose it again, or the close button in the pane, to stop. The pane is read-only and hidden on phones; it is not a second editor. |

Closing one tab with unsaved changes asks whether to **Save** them first, close with **Don't save**, or **Cancel**. When several tabs with unsaved changes are about to close, a **Close tabs** prompt asks you to confirm with **Discard**. To close without either prompt, clear **Ask before discarding unsaved changes when closing a tab** in the **Requests** section of Preferences.

### Save all

**Save all** saves every open tab that has unsaved changes and is already in your collection: requests, flows and API specs. Choose it in the tab menu or the command palette, or press Ctrl+Shift+S (Command+Shift+S on macOS).

- A tab that was never saved is not saved, because it would need a name and a place. It stays open with its dot, no window appears, and the notice counts how many tabs were left out. The same goes for a tab that shows an older call from History and for a tab that asks whether to keep your version or the one on disk: save those from their own tab.
- The tabs are saved one after another. When one of them fails, the others are still saved. The notice says how many were saved and names the tabs that failed. Those tabs keep their dot, and the status bar shows **Not saved** with **Retry**.
- A tab without changes is not written, so a workspace file is only rewritten when its content changes.

To save without pressing anything, turn on **Save changes to saved requests automatically when I stop typing or switch tabs** in the **Requests** section of Preferences; see [Preferences](preferences-and-shortcuts.md#preferences).

## Welcome panel and getting started

A new, blank tab with no response shows the **Welcome to Gostman** panel. Its **Get started** list walks through six steps, each with a button that does it for you. To see the panel again, choose **Show welcome** in the **Help** menu or the command palette:

| Step | Button | Done when |
| --- | --- | --- |
| Send a request | **Send sample request**, a `GET` to `https://httpbin.org/anything?hello=world` | History has an entry |
| Save it to your collection | **Save request** saves the open request, or the last one you sent | The collection has a request you saved |
| Add a variable | **Open environments** | An environment, a global environment, the collection or one of its folders defines a variable that a saved request uses |
| Add a check | **Open the Checks tab** of the open or last saved request | A saved request has an assertion or a post-response script |
| Run your requests together | **Open the runner** | You have started a run |
| Explore features | **Explore features** opens the [feature list](preferences-and-shortcuts.md#explore-features) | You have opened it from this step |

Steps are worked out from your data, so after an import the steps it covers are already ticked. While steps remain, a button in the header names the next one and shows your progress, for example **Next: Add a variable 2/6**; it opens the same list. **Hide** in that list, or the close button on the panel, puts both away. When every step is done the button disappears and the panel no longer opens by itself. The **Show welcome** command in the command palette brings the panel back at any time.

The **Add a variable** step also shows how variables look: a name in double braces is underlined in blue when the active environment defines it and in orange when it is missing. **Read the tutorial**, under the list, opens the [tutorial](tutorial-first-collection.md), which goes through the same steps in more depth.

Below the list, **Other ways to start** offers:

- **Import requests** from Postman, Bruno, Insomnia, OpenAPI, HAR, .http files or curl.
- **Open a folder**, only where folder storage is available (see below).
- **Create a folder**, which adds a folder at the top level of the sidebar.
- **Paste a curl command**, which moves the cursor to the address bar; a curl command pasted there fills the request.

On a wider window, **Keyboard shortcuts** lists the main shortcuts.

## Storage menu

The button in the header shows where the collection lives.

- **Web app:** the button reads **This browser**. Selecting it opens a short menu that explains the collection is saved in the browser, so clearing the site data deletes it, and offers **Back up to a file** and **Get the desktop app**, which keeps the collection as files in a folder.
- **Desktop app:** the button reads **This computer** until you open a folder, then it shows the folder name. A warning icon marks a restricted folder and another marks unreadable files.

Folder storage and the Git panel exist only in the desktop app.

### The workspace menu

Choosing the button opens a menu. The shortcut for it is shown in the button tooltip; the **Switch workspace** shortcut is not active on the web.

- **This computer (no folder)** switches back to app storage.
- **Pinned** and **Recent** list the folders you opened. A folder that no longer exists is marked **Folder not found**.
- Choosing a folder switches to it and keeps the tabs of the current workspace.
- When the open folder is moved, renamed or its drive goes away, a bar above the request says that it cannot be found. Nothing is written to the old place and your unsaved changes stay in the app. **Locate** lets you pick the folder's new place (its trust, saved tokens and secret values come with it; a folder with another workspace id, or one already in your workspace list, is refused, and Gostman asks before it hands them over) and **Close folder** leaves it. A folder that is missing for a few seconds, for example during a `git checkout`, raises no bar. When the folder is back, by itself or through Locate, Gostman compares its files with how they were before it went away, by content and not by file time:
  - Nothing was edited in the app: the files are loaded and nothing is written.
  - You edited in the app and the files are as they were: your edits are saved.
  - Both changed: a bar asks **Load the files** or **Keep my edits**. Nothing is written until you choose, and edits made while the bar is up are not saved over the files.
  
  Request tabs with unsaved changes stay open in all three cases.
- Each folder has buttons to **Pin** or **Unpin**, **Rename** (only the name in the list changes, not the folder on disk), **Show in file explorer** and, for folders other than the current one, **Remove from list**. Removing a folder from the list leaves its files on disk and forgets its trust and saved tokens.

The footer of the menu has these actions:

| Action | Effect |
| --- | --- |
| Trust this folder | Shown only for a restricted folder |
| Open folder | Picks a folder to use as the collection. An empty folder becomes a new collection; a folder that already holds other files, such as a repository root, gets the collection in a `gostman` folder inside it |
| Save collection to folder | Writes the current collection into a folder you pick, or into a new `gostman` folder inside it when it already holds other files. The shared collection variables go to `gostman.yaml` and each collection's own to its top-level folder's `folder.yaml`, so every request resolves the same values as before; secret values stay in the keychain. A folder keeps one list of environments, so environments become shared; when two collections, or a collection and the shared list, both have an environment with the same name, the collection's one is renamed after it, such as `Dev (Ledger)`, and a dialog lists every renamed environment |
| Clone repository | Asks for a repository address, then a folder to clone into |
| Git | Opens the Git panel; needs an open folder |
| Reload from disk | Rereads the folder at once; changes made outside the app are also picked up by themselves within a few seconds. Needs an open folder |
| Show N unreadable files | Lists files that could not be read; shown only when there are some |
| Close folder | Returns to app storage; needs an open folder |

Files that cannot be read are skipped and left unchanged. Fix them, then choose **Reload from disk**. When no request can be shown because of them, for example while the only request file has a merge conflict, the sidebar says how many files could not be read and offers **Show files**.

### Conflicts in a shared folder

Gostman keeps one file for each request, folder and environment, so most work on two branches merges without a conflict. A few cases need a decision:

- **Two requests with the same name in the same folder** get the same file name. When both branches add one, Git reports an add/add conflict in that file. The file then holds both versions between `<<<<<<<` and `>>>>>>>` lines, and Gostman names the first marker line when it skips the file (**Show files** in the sidebar, or the message of `gostman run`). Copy each side into its own file under a different name; the `id` inside each is different, so both requests stay. Then add the files to Git.
- **Variables in an environment** are listed in one file. Two people who add different variables merge cleanly when the new variables land in different places: Gostman writes a new variable after the closest name before it in alphabetical order, and a file you ordered yourself keeps your order. Two new names that sort next to each other, such as `token_b` and `token_c`, are neighbours in the file, and Git reports a conflict you resolve by keeping both lines.
- **`.gostman/agent-requests.json`** lists the requests an agent made. `gostman init` and a new folder workspace write a `.gitattributes` line, `.gostman/agent-requests.json merge=union`, so two branches that each add ids merge without a conflict. An existing `.gitattributes` is never changed; add the line yourself. A file that already holds conflict markers is still read, and the next write makes it clean.

The first time Gostman saves a file you wrote by hand, it changes only the lines that changed: your quotes, comments, key order and `|` blocks stay as they are, and a save that changes nothing does not write the file.

### Trust

A folder you did not create opens as restricted. In a restricted folder, scripts, OAuth 2.0 settings, local MCP commands and [file reads](variables.md#reading-files) are switched off and the Git panel is read-only. Git runs there without the commands, filters and hooks the repository sets for itself, never contacts a remote, and shows a submodule only when it points at a different commit, not when files inside it changed. This needs Git 2.26 or newer. **Trust this folder** asks for confirmation, explains that requests can carry scripts, OAuth 2.0 settings, local MCP commands and file reads that run when a request is sent and can read your variables, and that the folder's `network` section and [secret references](secrets-and-network.md) apply once it is trusted, and then lifts the restriction.

Opening a restricted folder shows a notice that says so. A request that is stopped because the folder is restricted shows a **Trust this folder** button in the response pane.

## Git panel

The **Git** panel is a desktop feature. It works on the open folder, so open or save the collection to a folder first, or clone a repository from the workspace menu. Open it with **Git** in the workspace menu, or with the branch name in the status bar at the bottom of the window (it reads **Git** when the folder is not a repository yet). The panel refreshes when the app window regains focus.

![The Git panel with one changed request file, its diff showing the URL change, and a commit message ready to commit](../screenshots/git-panel.webp)

If the panel cannot work, it says why:

- **Git is not installed**, with an install hint.
- **Git works on folder workspaces**, when no folder is open.
- **Git cannot use this folder**, with the reason Git gave.
- **This folder is not a Git repository**, with an **Initialize repository** button.

In a repository, the header shows the current branch (or **Detached HEAD**) and the buttons **Fetch**, **Pull** and **Push**. Pull and Push show how many commits you are behind or ahead. When the collection is one folder of a larger repository, such as `gostman/` in your project, the header also shows that folder: only changes inside it are listed, and **Stage all**, **Commit all changes**, **Stash changes** and the whole-repository history leave other files alone; a commit takes only the staged files inside the folder, and files you staged elsewhere in the repository stay staged (a commit that finishes a merge takes everything, as the merge does), while branches, pull and push apply to the whole repository. In a restricted folder, the panel shows a notice with a **Trust this folder** link and everything that changes the repository is disabled.

The panel has five sections: **Changes**, **Branches**, **Stashes**, **History** and **Remotes**. Output from a Git operation appears in a notice at the top. If a Git command prints more than 8 MiB, Gostman shows an error that says so instead of a cut-off result.

### Changes

The left side lists files in up to three groups: **Conflicts**, **Staged** and **Changes**. Each row shows a status letter (for example Modified, Added, Deleted or New) and a one-line summary of what changed in the request, folder or environment, such as `URL changed from ... to ...`, `Headers: X-Api-Key added and Authorization changed`, `Moved from old/get-users.yaml` or `Request "Get users" added`. Gostman reads each side of a request, folder or environment file with the same loader it uses to open the folder, so the summary talks about the request and not about YAML lines. A row whose scripts changed starts with **Scripts changed** in the warning colour. Comment files (see [Review comments](#review-comments)) appear as rows of their own that say what was added, such as `Reply added on "Get users"`.

- Select a file to see its diff on the right. For a request, folder or environment file (`.yaml`) a summary of the changes sits above the diff, and when a pre-request or post-response script changed a warning says that scripts run when the request is sent, so read them before you trust the change. The **Fields** view lists what changed by field: method, URL, query parameters, headers, authentication, body, scripts, checks and the rest, with removed and added values under each name. Header and parameter rows are matched by name, so a changed value shows as one removed and one added row. The **Lines** view is a line diff of the file as Gostman reads and writes it, so a different line ending or field order is not a change; added lines, removed lines and hunk headers are coloured. A binary file shows **This file is binary, so there is no line diff.** A request file over 1 MB lists what changed in the summary but shows no diff.
- Secret values are never shown. Whatever the diff, the summary, the Lines view, the History and the text sent to AI for a commit message use the rules of [Scan for secrets](runner-load-and-scan.md#scan-for-secrets): a header, query parameter, variable or body field with a name such as `Authorization`, `token`, `password`, `secret`, `key` or `cookie`, a value in an authentication section, a password in an address and anything that looks like a known token format is shown as `*** (` and eight characters of a fingerprint `)`. The fingerprint differs when the secret changes, so you can see that it changed without seeing it. Variable references such as `Bearer {{token}}` stay visible. A file Gostman cannot read as a request (broken YAML, conflict markers) shows git's text diff with the same names and token formats hidden line by line, which is best effort. The two sides of the conflict editor are the file itself, because you edit them, and show everything in it.
- Use the plus and minus buttons to stage and unstage a file, or **Stage all**.
- Use the discard button on an unstaged file to restore it. A prompt warns that this cannot be undone.
- Use the history button on a row to open the History section for that file.
- Type a **Commit message**, or with AI turned on choose **Suggest message with AI** to draft one from the changes after a preview of what is sent (see [AI features](ai.md#what-ai-can-do)), then choose the commit button. With nothing staged, the button reads **Commit all changes**; otherwise it reads **Commit N staged files**. Committing is disabled while conflicts remain. When every conflict is resolved and nothing differs from the last commit, for example because you kept your side everywhere, the button reads **Commit the merge** and finishes it.

### Copy a change summary

**Copy change summary**, above the file list, copies a plain-language description of every listed change: a line for each request, folder and environment that was added, deleted or changed (what changed in it, with the names of the headers or variables and never their secret values), a list of the requests whose scripts changed under a warning, and a count of files that are not Gostman files. Paste it into a commit message or a pull request. Nothing is sent anywhere and no AI is involved.

The same summary exists for a whole branch: **Copy pull request description** in the **Remotes** section describes everything the current branch changed compared with `main` (or `master`, or the default branch of the first remote), up to 500 files, so it works after you have committed. Gostman opens no connection to GitHub for it. It does not create the pull request: **Create pull request in browser** opens the code host's page for the branch, and you paste the description there.

### Branches

- **Create branch** makes a branch from the current commit.
- Local branches show a **current** badge, their upstream and a **Switch** button. Other local branches also have a delete button that asks for confirmation; Git refuses if the branch has unmerged commits.
- **Remote branches** have a **Check out** button.

### Stashes

A stash sets uncommitted changes aside. **Stash changes** takes an optional note. Each stash has **Apply**, **Pop** and a drop button, and dropping asks for confirmation.

### History

Enter a file path to see the history of one file, or leave it empty for the whole repository, and choose **Show history**. Selecting a commit of a single file shows its diff against the previous version, in the same **Fields** and **Lines** views. **Compare with** chooses another commit of that file to compare against instead, so you can see how a request differs between any two versions. **Restore this version** replaces the file with that commit's content after a confirmation.

With no file path, each commit has a graph on its left: one lane per line of development, a dot per commit, merge commits drawn as a hollow dot, and branch and tag names next to the subject. The list covers local branches, remote branches and tags, not only the current branch.

### Remotes

While the repository has no remote, **Create GitHub repository** sits above the list: it takes a repository name (the folder name by default, or `owner/name`) and **Private** or **Public**. When the GitHub command line `gh` is installed and signed in, Gostman runs `gh repo create` for you without a shell and adds the new repository as `origin`; otherwise it opens `github.com/new` in your browser with the name and visibility filled in, and you add the address with **Add remote** afterwards. Gostman never asks for or stores a GitHub token; sign-in stays with `gh` or your browser. Push once the remote exists.

**Add remote** takes a name (default `origin`) and an address. Each remote has a **Change** button for its address. **Create pull request in browser** and **Copy pull request description** appear once a remote exists.

### Merges and conflict resolution

When a merge is in progress, a notice says to resolve each conflicted file and commit to finish, shows how many files are still in conflict and offers **Abort merge**. Aborting undoes everything from the merge, including resolutions you already made, and asks for confirmation.

Select a file under **Conflicts** to open the conflict editor:

- **Ours** and **Theirs** show each side, with **Accept ours** and **Accept theirs** buttons. A side whose file was removed shows **Deleted on this side**.
- **Compare fields** (for `.yaml` files) replaces the two text sides with a list of the fields that differ between ours and theirs, such as method, URL or one header. **Show sides** goes back.
- **Result** is an editable text area. **Accept both** puts the two sides together, and **Reset** restores the working file.
- If the result still contains conflict markers, a warning appears and **Mark resolved** stays disabled.
- **Mark resolved** saves the result for that file.

## Last changed by

In a folder workspace that is a Git repository, a quiet line sits under the request bar, under the title of the folder settings and above the variables of an environment:

`Changed by Ben · 3 days ago · Point get users at v2`

It shows the author, the time and the subject of the last commit that touched the file of that request, folder or environment. Hover it for the exact date and the short commit hash. Choose it to open the Git panel's **History** section filtered to that file.

- A file with changes that are not committed yet reads **Uncommitted changes · last commit by Ben · 3 days ago**, or **Uncommitted changes** when it was never committed. A file that is committed nowhere reads **Not committed yet**.
- Gostman asks Git for one file at a time, only when you open the request, folder or environment. The answer never delays opening a request; the line simply appears when Git answers, and Git gets 8 seconds. It is kept until the Git panel state refreshes (when the window regains focus, after a pull or branch switch, and when the requests or folders change), so reopening a request does not ask again.
- Nothing shows in the web app, outside a folder workspace, outside a Git repository, or when Git is missing.
- The line names the author of the commit. Gostman does not read a request's content to guess who wrote which field.

## Review comments

Comments let teammates review a request or a folder inside the app without a server. They live in the folder, so they travel through the same commit, push, pull and merge as the requests. This is desktop-only: the web app keeps its data in the browser and has nowhere to share comments, so it hides the feature.

Open a request and choose **Comments** (under **Advanced** in the simple interface; it appears on its own once a request has threads). Folders have a **Comments** tab in their settings. A request must be saved first. Each thread has:

- the author (your Git `user.name`; when Git has none, the panel asks for a name once and keeps it in Preferences and with each comment), the time, and the text as Markdown, written and shown the same way as Notes and descriptions;
- replies, **Resolve** and **Reopen**, and **Delete thread** after a confirmation. Resolved threads are hidden behind **Show N resolved threads**.
- A comment that looks like a credential gets a warning above the box. Gostman does not block it: it is your repository, and comments are saved as plain text. The comment text is hidden in the Git panel's diff, History and summaries by the rules of [Scan for secrets](runner-load-and-scan.md#scan-for-secrets). A comment can hold 8,000 characters.

The sidebar shows a count badge on every request and folder with open threads. Resolved threads do not count.

### Where comments are stored

```
.gostman/comments/<thread id>/<record id>.yaml
```

Every comment, reply, resolve and reopen is its own small file that is written once and never changed. A record names its target by the id inside the request or folder file, not by its path, so renaming or moving a request keeps its comments. The ids are a UTC time plus 12 random hex characters.

That is what makes them safe to merge: two people who comment on the same request on two branches create different files, and Git merges new files without a conflict. The thread order is the record time, then the record id, so every computer shows the same order. Whether a thread is resolved is decided by its newest resolve or reopen record, never by an edited field. There is no file that two people both edit, so there is nothing to resolve by hand.

- The folder starts with a dot, so Gostman's scanner, the runner, `gostman run`, every exporter (Postman, Bruno, OpenAPI, cURL, HAR, `.http`, Hurl), the mock server and the importer never read it. A comment file is never sent, run, exported or imported.
- A thread whose request was deleted stays on disk and is not shown; restoring the request brings it back. A reply that reaches a thread after another branch deleted it is skipped and counted in the panel notice.
- Files that cannot be read (conflict markers, broken YAML, a file in the wrong folder, a time that is not a time) are skipped and counted in a notice, and never stop the other comments from loading. Gostman reads at most 5,000 comment files of 64 KB each.
- Comments reload when the window regains focus, after a pull or branch switch, and after you add or change one. There is no live watch.
- If the repository's own rules ignore `.gostman/`, the panel warns that comments will not be shared. In a folder that is not a Git repository, comments stay on that computer.
- In the Git panel, comment files are listed as **Comments** and described in words, for example `Comment added on "Get users"`. **Copy change summary** and **Copy pull request description** gain a **Comments** section such as `2 comments added on "Get users"`.
- AI features, the MCP server and `gostman mcp` do not read or write comments. Agents act on requests and runs, and review remarks are between people.

## Recently deleted

Deleting a request, a folder, an environment, a flow or an API spec keeps a copy in **Recently deleted**, opened from the **+** menu of the sidebar, from **Data** in Preferences or from the command palette. This holds for every item of a multiple selection and when two deletes happen at the same time. If Recently deleted cannot be written, for example because the disk is full, nothing is deleted and a message says why. After a delete, a short message offers **Undo**, which restores what was just deleted. Recently deleted keeps at most 500 items, so one delete of more items than that is refused. Each row shows what it was, when it was deleted and how many days are left; **Restore** puts it back (a request goes back into its folder if that folder still exists; a folder deleted with its contents comes back as the whole tree, with every subfolder, request, folder setting, environment set to it and spec link, in the same order and nesting, and an environment that was in use is in use again; a folder deleted with **Delete, keep contents** takes back the requests and subfolders it held when they are still where it left them) and the trash button removes it for good. **Delete all permanently** removes everything. Items are purged 30 days after deletion, the next time Recently deleted is read or written.

Recently deleted belongs to the storage you are using: the app data folder, a folder workspace (kept in `.gostman/trash/`, which has its own `.gitignore` so it never reaches Git) or the browser. Secret values are never copied into it. They stay in the keychain for 30 days after you delete the environment, so a restored environment finds its secret values again on this computer within that time; after that, or on another computer, a restored secret variable keeps its secret mark and comes back with no value. Deleting everything with **Delete all data** also clears Recently deleted.

## What is desktop-only

- Opening folders, saving to a folder, cloning, workspace switching, the Git panel, **Last changed by** and review comments need folder storage, which exists only in the desktop app.
- The web app keeps the collection in the browser and has no Git panel. See the [README](../README.md#web-version) for the other differences between the web and desktop apps.
