# Getting started

Gostman runs in the browser, as a desktop app and as a command line. This page shows how to open or install each one, send a first request and find where your data is kept.

## Choose how to run it

- **Browser:** open [gostman.com/web](https://gostman.com/web), paste a URL and press Send. There is nothing to install and no account.
- **Desktop:** download the installer for your system from [Install the desktop app](#install-the-desktop-app). The desktop app reaches local and private addresses and has the settings and features that need the operating system, such as the Git panel and proxy settings.
- **Command line:** run a collection in a script or a CI pipeline with the single `gostman` binary. See [Install the command line](#install-the-command-line).

## Install the desktop app

Download the latest build from the [releases page](https://github.com/kunalgoesbyken/gostman/releases/latest).

| Platform | File | Notes |
| --- | --- | --- |
| Windows | `winget install kunalgoesbyken.Gostman` | WinGet, included in Windows 11 and current Windows 10. It runs one of the two installers below. A new version can take a day or two to appear there. |
| Windows | `Gostman-windows-amd64.exe` | Installer for all users. Needs administrator rights. Start menu and desktop shortcuts and an uninstaller. It also installs the `gostman` command line, and can add it to the system PATH. |
| Windows | `Gostman-windows-amd64-user.exe` | Installer for you only. No administrator rights needed. Installs into your user profile with the same shortcuts and uninstaller, and updates itself without a prompt. It also installs the `gostman` command line, and can add it to your PATH. |
| Windows | `Gostman-windows-amd64-portable.zip` | Portable, no installation: `Gostman.exe` and the `gostman` command line in a `cli` folder beside it. Unzip it anywhere you can write. |
| Windows | `Gostman-windows-amd64-portable.exe` | The app alone as a single executable, no installation. |
| Windows | `gostman-cli-windows-amd64.zip` | The `gostman` command line only. macOS and Linux archives are `gostman-cli-darwin-arm64.tar.gz`, `gostman-cli-darwin-amd64.tar.gz` and `gostman-cli-linux-amd64.tar.gz`. |
| macOS | `brew install --cask kunalgoesbyken/tap/gostman` | Homebrew. Intel and Apple Silicon. The cask removes the download quarantine, so Gostman opens without a warning. |
| macOS | `Gostman-darwin-universal.dmg` | Intel and Apple Silicon. Drag Gostman to Applications, then see the first launch steps below. |
| Linux | `Gostman-linux-x86_64.AppImage` | Any distribution. Run `chmod +x Gostman-linux-x86_64.AppImage`, then start it. Newer Ubuntu releases may need `libfuse2`. AppImage managers keep it up to date. |
| Linux | `Gostman-linux-amd64.deb` | Debian and Ubuntu. Run `sudo apt install ./Gostman-linux-amd64.deb`. The app is `gostman-desktop` and the `gostman` command line is in the same package. |
| Linux | `Gostman-linux-amd64.tar.gz` | Other distributions. Requires GTK 3 and WebKitGTK 4.1. Unpack it with `sudo tar -xzf Gostman-linux-amd64.tar.gz -C /`. It installs `gostman-desktop` and `gostman` in `/usr/bin`. |
| Arch Linux | [`gostman-bin`](https://aur.archlinux.org/packages/gostman-bin) | Community package in the AUR. Install it with an AUR helper, for example `yay -S gostman-bin`. |

The builds are not code-signed yet, because signing certificates cost money each year. Sponsorship through [GitHub Sponsors](https://github.com/sponsors/kunalgoesbyken) goes toward them. Until then, the operating system asks for confirmation the first time:

- **Windows:** SmartScreen shows "Windows protected your PC". Choose **More info**, then **Run anyway**.
- **macOS:** open Gostman once from Applications. macOS blocks it. Open **System Settings**, then **Privacy & Security**, scroll down to the message about Gostman and choose **Open Anyway**. Confirm with your password. Or run this in Terminal once, then open the app as usual:

  ```bash
  xattr -dr com.apple.quarantine /Applications/Gostman.app
  ```

  Installing with `brew install --cask kunalgoesbyken/tap/gostman` skips all of this.

Windows needs the WebView2 runtime, which ships with Windows 10 and 11. The installer fetches it when it is missing.

## Install the command line

On Windows, both installers include the command line in a `cli` folder inside the install folder, next to the app. The components page lets you leave it out and choose whether the folder is added to the PATH; open a new terminal after installing to use `gostman`. The command line includes the terminal app (`gostman tui`) and the MCP server for coding agents (`gostman mcp`). A PATH too long for the installer to read is changed through PowerShell; if that does not work, or the install folder has a `;` or `%` in its name, the installer leaves the PATH alone and tells you the folder to add yourself.

For a silent install or update (`/S`), these switches choose the parts. Put `/D=<folder>` last, without quotes.

| Switch | Effect |
| --- | --- |
| `/PATH=0` | Install the command line but leave the PATH alone. |
| `/PATH=1` | Install the command line and add it to the PATH, also on an update of a copy that did not have it there. |
| `/CLI=0` | Leave out the command line, and with it the PATH entry and the terminal app menu. |
| `/CLI=1` | Install the command line, also on an update of a copy that left it out. |
| `/TUI=0` | Leave out the terminal app menu: **Open in Gostman terminal app** on folders. |
| `/TUI=1` | Install the command line and add the terminal app menu, also on an update of a copy that left it out. |
| `/EXPLORER=0` | Leave out the Windows Explorer menus: Gostman in **Open with** for `.yaml`, `.yml` and `.json` files, and **Open in Gostman** on folders. |
| `/EXPLORER=1` | Add the Explorer menus, also on an update of a copy that left them out. |

Without switches a silent install installs the command line, adds it to the PATH, adds the terminal app menu and adds the Explorer menus, and a silent update keeps what the installed copy had. A copy installed before the command line existed gets the command line on its next update, but not the PATH entry. A copy installed before the terminal app menu existed gets the menu on its next update, if it has the command line.

The components page also has **Terminal app folder menu**, on by default. It adds **Open in Gostman terminal app** to the menu of a folder and of the empty space inside one (under **Show more options** on Windows 11). It opens the folder in `gostman tui` in a console window. The window closes when you quit the terminal app, and waits for Enter when the folder is not a Gostman workspace, so that you can read why. It needs the command line, so it is left out when the command line is, and the uninstaller removes it.

The portable zip needs none of this: the app updates the `cli` folder beside it together with itself. The installers do the same for `cli\gostman.exe`: when a program such as `gostman mcp` is running from it, the old file is renamed to `gostman.exe.old` and the new one is written, and a later install or Gostman start deletes the old one once nothing uses it. If the command line still cannot be replaced, the installer leaves it as it was, and Gostman shows that it is older than the app in **Preferences**, **Updates**. Run the installer again after closing the programs that use it.

The install scripts pick the right archive for your system, check it against the release's `SHA256SUMS` and put `gostman` in your user folder. On macOS and Linux:

```bash
curl -fsSL https://gostman.com/install.sh | sh
```

On Windows, in PowerShell:

```powershell
irm https://gostman.com/install.ps1 | iex
```

`install.sh` installs to `~/.local/bin`, or to `/usr/local/bin` when you run it as root, and tells you if that folder is not on your PATH. `install.ps1` installs to `%LOCALAPPDATA%\Programs\Gostman\cli`, the same folder the Windows installers use, and adds it to your user PATH. Set `GOSTMAN_VERSION` to install a version other than the latest, and `GOSTMAN_INSTALL_DIR` to choose the folder. To read a script first, open it at [gostman.com/install.sh](https://gostman.com/install.sh) or [gostman.com/install.ps1](https://gostman.com/install.ps1).

With Homebrew, on macOS or on Linux with an Intel or AMD processor:

```bash
brew install kunalgoesbyken/tap/gostman-cli
```

With Scoop, on Windows:

```powershell
scoop bucket add gostman https://github.com/kunalgoesbyken/scoop-gostman
scoop install gostman-cli
```

Each release also includes `gostman-cli-<os>-<arch>` archives with a single `gostman` binary. With Go installed, you can also build it from source:

```bash
go install github.com/kunalgoesbyken/gostman/cmd/gostman@latest
```

On macOS the binary is not notarized. Run `xattr -d com.apple.quarantine gostman` once. The [command line reference](cli.md) lists every command.

## Uninstall

Gostman keeps your requests, history, cookies and backups in a data folder, and your saved tokens in the system keychain. Removing the app does not remove them, so a reinstall finds everything where you left it. To remove them too, open **Preferences**, **Data**, choose **Delete all data** and confirm, before you uninstall. That also clears the saved tokens from the keychain. See [Delete all data](preferences-and-shortcuts.md#data).

**Windows**

- **Installer (all users or you only):** open **Settings**, **Apps**, **Installed apps**, find Gostman and choose **Uninstall**. The uninstaller asks whether to delete your Gostman data (requests, history, saved tokens). The default is No. For a silent uninstall, run `"<install folder>\uninstall.exe" /S`, and add `/PURGE=1` to delete the data as well. It stops with a message while Gostman is running; close it and try again.
- **Portable:** close Gostman and delete the file or the folder you unzipped. Your data stays in `%APPDATA%\Gostman` and the browser data of the window in `%LOCALAPPDATA%\Gostman`; delete them if you want them gone. Older versions kept that browser data in `%APPDATA%\<name of the exe>`; the first start of the new version copies it over and leaves the old folder in place.
- **Scoop:** run `scoop uninstall gostman`, and `scoop uninstall gostman-cli` for the command line. Scoop leaves the data folder, so use **Delete all data** first.

**macOS**

- **App:** quit Gostman and drag it from Applications to the Bin.
- **Homebrew:** `brew uninstall --cask gostman`.
- **Data folder:** `rm -rf ~/Library/Application\ Support/Gostman`. Older versions kept it in `~/.local/share/Gostman`; Gostman keeps using that folder until the new one exists, so remove it too if it is there.
- **Keychain:** open Keychain Access and search for "Gostman", or use **Delete all data** first.

**Linux**

- **deb:** `sudo apt remove gostman`. This removes both `gostman-desktop` and the `gostman` command line.
- **AppImage:** delete the file.
- **tar.gz:** delete `/usr/bin/gostman`, `/usr/bin/gostman-desktop`, `/usr/share/applications/gostman.desktop`, `/usr/share/pixmaps/gostman.png` and `/usr/share/doc/gostman`.
- **Data folder:** `rm -rf ~/.local/share/Gostman`, or `$XDG_DATA_HOME/Gostman` when `XDG_DATA_HOME` is set to an absolute path (a relative value is ignored).

The command line from `install.sh`, `install.ps1` or a `gostman-cli` archive is one file: delete `gostman` (`gostman.exe` on Windows). With Homebrew, run `brew uninstall gostman-cli`; with Scoop, `scoop uninstall gostman-cli`.

## Check your download

Every release has a `SHA256SUMS` file with the SHA-256 of each file. Download it next to your file and compare:

```bash
sha256sum --ignore-missing -c SHA256SUMS
```

It prints `Gostman-linux-amd64.deb: OK` for a file that matches. On macOS, run `shasum -a 256 Gostman-darwin-universal.dmg` and compare the result with the line for that file in `SHA256SUMS`. On Windows, in PowerShell, `(Get-FileHash .\Gostman-windows-amd64-user.exe).Hash` must equal the line for that file in `SHA256SUMS`.

### Check the signature

A checksum shows that a file arrived whole. It does not show who published `SHA256SUMS`, because it is downloaded from the same place as the file. `SHA256SUMS.sig` is an Ed25519 signature of `SHA256SUMS`, made when the release is built with a private key that is kept as a secret of the build. The public key is in [`gostman-gui/release-key.pub`](https://github.com/kunalgoesbyken/gostman/blob/main/gostman-gui/release-key.pub), and the desktop app has a copy that it checks before it installs an update. New releases start `SHA256SUMS` with a line `# version 1.36.0` that names the release, so the signature covers the version too. The desktop app refuses an update whose `SHA256SUMS` has no such line or names another version. The install scripts and the GitHub Action do the same, and still install the releases before 1.36.0, which have no such line, when you ask for one by its version. `sha256sum -c` skips the line.

The install scripts and the GitHub Action check the signature too when they find `openssl` 3 or later (also Homebrew's `openssl@3`). They stop when the signature does not match or `SHA256SUMS.sig` cannot be downloaded. Every release since 1.15.1 has one. Without an `openssl` that can check it, they say so and go on with the checksum alone. Windows PowerShell has no built-in Ed25519 check, so `install.ps1` needs an `openssl.exe` on the PATH, such as the one that comes with Git for Windows.

To check by hand, download `SHA256SUMS` and `SHA256SUMS.sig` of the release (here the latest one), and save the key as a PEM file. `openssl` cannot read `release-key.pub` as it is: the PEM is the same key with a fixed 12-byte header in front.

```bash
curl -fsSLO https://github.com/kunalgoesbyken/gostman/releases/latest/download/SHA256SUMS
curl -fsSLO https://github.com/kunalgoesbyken/gostman/releases/latest/download/SHA256SUMS.sig
cat > release-key.pem <<'PEM'
-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEA5e0+9VQInC8EZ0N7vi1bvTtIm67KEGYXuz8U0C4syy8=
-----END PUBLIC KEY-----
PEM
openssl pkeyutl -verify -pubin -inkey release-key.pem -rawin -in SHA256SUMS -sigfile SHA256SUMS.sig
```

It prints `Signature Verified Successfully`. A `SHA256SUMS` or a `SHA256SUMS.sig` that was changed prints `Signature Verification Failure` instead, and `openssl` exits with 1. Any other message, such as an unknown option `-rawin`, means this `openssl` is too old (it must be 3.0 or later). To see that the key is the one in the repository, build the PEM from the file: `printf -- '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA%s\n-----END PUBLIC KEY-----\n' "$(tr -d '[:space:]' < release-key.pub)"`. Then run `sha256sum --ignore-missing -c SHA256SUMS` as above, in the folder with the files you downloaded.

## Use it from an editor or a coding agent

The [VS Code extension](vscode.md) sends a request from its file, runs the collection in the Test Explorer, picks the environment from the status bar, runs flows, lints an OpenAPI spec and scans for secrets from the editor; install it from the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=Gostman.gostman) after the command line. `gostman mcp` serves a workspace to Claude Code, Codex and Cursor; see [Use from a coding agent](agents.md).

## Send your first request

1. Choose a method, type a URL and press **Send**.
2. Read the response below the request: **Body** in Pretty or Raw, **Headers** and **Cookies**, with the status, time and size beside them.
3. Press **Save** to keep the request in your collection, or **Code** to copy it as code in one of 21 targets, from cURL and Python to C#, Swift, PowerShell and wget.

![Opening the List todos request, sending it, then reading its three passing checks and the timeline of the exchange](../screenshots/gif-first-request.webp)

Next, the [tutorial](tutorial-first-collection.md) takes about fifteen minutes to turn one request into a tested collection with an environment, chained requests and a run from the command line.

![Gostman sending a POST request with a JSON body and showing the pretty-printed response](../gostman-gui/frontend/src/assets/landing/rest.webp)

The first time you open Gostman, the start page lists five **Get started** steps: send a sample request, save it, add a variable in an environment (or in the collection variables) and use it in a saved request, add a check and run your requests together. Each step has a button that takes you to the right place. Until you finish them, a **Get started** button in the header shows the next step. It is hidden while the Quick tour strip below is showing, so only one guide is on screen at a time; while a dialog is open the strip hides and the button shows instead.

A **Quick tour** strip with a few tips (variables, the Tools menu, the command palette) appears above the status bar once you have a request or a sent call and the start page is still open. It has its own row, so it never covers the request or the response, and a message such as "was saved" appears above it. On a window narrower than 640 pixels the strip is not shown, to leave room for the response, and the **Get started** button stays; **Show tour** in the **Help** menu still plays it. Its step count only includes tips you have not done yet: if you already sent a request, the tour starts at the variables tip as step 1. **Skip tour** or Escape closes it, and **Show tour** in the **Help** menu plays it again from the first tip.

From the command line, the same request is:

```bash
gostman send GET https://example.com -H 'Accept: text/html'
```

The pages on [requests and responses](requests-and-responses.md) and [protocols](protocols.md) cover everything the editor can do.

## Find a feature

Gostman has a lot of features and none of them sits behind a setting. Three places list them:

- **Tools** in the header groups them by job: Build, Test, Automate, Mock and capture, Share, and Git. The web app leaves out the tools that need the desktop app, and a group with nothing left, such as Mock and capture.
- **Commands** (`Ctrl+K`, or `Cmd+K` on macOS) searches every action by name.
- **Explore features** is a searchable catalogue of everything Gostman can do. **Try it** opens a feature with sample data and **Learn more** opens its page in these docs.

![The Tools menu open in the header, with Build, Test, Automate, Mock and capture, and Share and Git sections](../screenshots/tools-menu.webp)

![Opening Explore features from the command palette and searching it for snapshot and for secrets](../screenshots/gif-explore-features.webp)

## Where your data is kept

Gostman has no accounts and no cloud sync. Requests, collections and environments stay on your device.

- **Desktop:** in the app data folder, or as plain YAML files in any folder you open with **Open folder**. See [Folders, mock server and capture](workspaces-and-mock.md).
- **Web:** in this browser's IndexedDB, a database the browser gives each site. It can grow to the space the browser allows for the site, usually a share of the free disk space, so large collections and bodies of several megabytes fit. Preferences, the welcome screen and shortcuts stay in local storage. Clearing the site data for gostman.com deletes everything. If the browser has no IndexedDB, as in some private windows, the data stays in local storage, which holds only about 5 MB.

Data saved by an earlier version of the web app in local storage moves to IndexedDB the first time you open the app. The old copy is removed only after the new one has been read back and matches, so closing or reloading the page while it moves loses nothing.

**More than one tab (web).** You can keep Gostman open in several tabs or windows of the same browser. What you save is shared: folders, requests, environments, global variables, collection settings, history, cookies, flows, API specs and Recently deleted. A change in one tab shows in the others a moment later, and their open tabs, unsaved changes and focus stay as they are. When two tabs change the same item at once, the later save wins for the fields that clash and the rest of both edits is kept. When one tab deletes an item that another tab changed, the save that comes later wins. Each tab keeps its own open tabs and unsaved drafts, and gets them back after a reload; a tab opened fresh starts from the tab you used last, and a duplicated tab starts from the one it was copied from. Gostman keeps the drafts of up to 10 tabs and drops the oldest closed one first. **Restore** and **Delete all data** in one tab apply to every tab, and the others reload.

Both make an automatic copy of your data at most once a day and when a new version first starts, keep the last 10, and let you restore one under **Preferences**, **Data**. See [Backups](preferences-and-shortcuts.md#backups).

## What Gostman connects to

Gostman has no telemetry, analytics or crash reporting in the desktop app, the web app or the command line. Nothing about what you do is sent to the project. Each surface makes these network calls and no others:

| Surface | Network calls |
| --- | --- |
| Desktop app | The hosts you send requests to, including OAuth 2.0 servers and addresses you import from. Git remotes when you use the Git panel. The secret managers you set up. Your AI provider, only while AI is switched on and you use it. `api.github.com` at most once a day to look for a new version, and `github.com` to download it, unless you switch off **Check for new versions** under **Preferences**, **Updates**. |
| Command line | The hosts in the collection or on the command line, and the spec addresses you pass to `lint`, `mock --openapi` and `run --contract`. Secret managers only with `--secrets` or `--secrets-env-file`. It never checks for updates. |
| Web app | Requests go through a relay, because browsers cannot call most APIs directly: the hosted relay at `gostman.com/api/proxy` by default, or [a relay on your own computer](cli.md#local-relay-for-the-web-app). WebSocket connections and AI providers are called straight from your browser. |
| Website | The home page shows the project's GitHub star count, read from GitHub through `gostman.com/api/stars`, or from `api.github.com` in your browser when that fails. The home page and the guide pages (such as `/grpc-client` and `/postman-alternative`) count visits with Vercel Web Analytics, which sets no cookies; the address is reported without the part after `#`, and visits to the web app and the docs are not counted. |

The hosted relay sends your request and returns the answer. It stores neither, and its only log line is written when sending the answer back fails, with that error's text. Vercel, which hosts the site, keeps its standard request logs for the relay, such as the time, the path (for example `/api/proxy?prepare=1`), the status code and the client IP address. The request you send travels in the body of the call, which is not logged. If you would rather nothing went through a third party, use the desktop app, the command line or a local relay.

## Limits of the web version

Browsers cannot call arbitrary APIs directly, so the web version relays requests through a small proxy. The consequences:

- The hosted proxy cannot reach `localhost` or private network addresses. Use the desktop app for local APIs, or start `gostman relay` on your computer and choose it under **Preferences**, **Privacy**; see [Local relay for the web app](cli.md#local-relay-for-the-web-app).
- The web app has no proxy, CA certificate or client certificate settings. Use the desktop app, or start `gostman relay` with `--proxy`, `--cacert` or `--client-cert`.
- A gRPC stream is collected and shown when it ends. Messages for a client stream are written up front as a JSON array.
- Responses larger than 3 MB are truncated. The desktop app reads up to 50 MB.
- The hosted proxy ends every request after 30 seconds, whatever its timeout says, so **No timeout** is disabled in **Preferences** and in the request **Settings** until you choose a local relay. The desktop app and a local relay wait as long as you ask.
- Imports are limited to 10 MB of files. The desktop app and `gostman import` read up to 128 MB, so use one of them for a larger export.

To run the web app and its proxy on your own server, see [Self-hosting the web app](self-hosting.md).

## Next steps

- [Tutorial: test an API](tutorial-first-collection.md), about fifteen minutes from an empty collection to a tested one
- [Example collections](../examples/README.md) you can open or run right away
- [What is free in Gostman](free-features.md)
- [Variables](variables.md) and [folder settings](folder-settings.md) to organise a collection
- [Gostman in CI](ci.md) to run it in a pipeline
- [Use from a coding agent](agents.md) to let Claude Code, Codex or Cursor call your API
