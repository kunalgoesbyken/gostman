# Secrets and network settings

This page covers how Gostman keeps secret variables, how to read values from a secret manager (HashiCorp Vault, AWS Secrets Manager, Azure Key Vault and Google Cloud Secret Manager) or a password manager (KeePassXC, 1Password, Bitwarden and Bitwarden Secrets Manager), how to see and delete stored cookies, and how to set a proxy and certificates in the Network settings dialog. For how variables are scoped and which one wins, see [Variables](variables.md).

## Secret variables

Each row of an environment, and of a collection variables list, has a lock button. Select it to mark the variable as secret (**Mark as secret**); select it again to return to **Stored in plain text**.

- A secret value is masked in the table. The eye button (**Show value** and **Hide value**) reveals it.
- Secret values are kept in the system keychain or an encrypted file on this computer, never in the collection folder or in exports. On the web they stay in the browser and are left out of exports.
- Only the name of a secret variable is written to the environment file (or, for collection variables, to `gostman.yaml` or the top-level folder's `folder.yaml`), never its value. Copying a workspace folder to another computer leaves the secret values behind.

Values read from the computer's environment with `{{process.env.NAME}}` (desktop app, trusted folders, names you allowed under **OS variables**) are always secret. They are held in memory only, so nothing in a folder, in the app's storage, in history, in an export or in a shared link carries them. See [Operating system variables](variables.md#operating-system-variables).

- A secret value leaves the keychain only when you remove it: deleting a variable, an environment, a folder or a collection variable, turning its lock off, or renaming the variable (the value moves to the new name). A branch switch, a `git pull`, a merge conflict, an unreadable file or a restored backup never removes one, because those changes do not come from you. Deleting an environment keeps its secret values for 30 days, as long as the environment stays in **Recently deleted**, so restoring it brings them back; after that they are removed.
- Secret values belong to the workspace, not to the folder's address. A workspace folder that Gostman created carries a random `id` in `gostman.yaml`, and the values are filed under it, so moving or renaming the folder keeps them. When you open a folder with an id that already has saved values on this computer, for example a moved folder or a second clone of the same repository, Gostman asks once whether to use those values there; **No** (the default) gives the folder its own. The id is also in a public repository, so another folder can copy it, and that is why the question exists: values are never handed to a folder without your answer, and never before you trust the folder. If the id of a workspace you already use changes or disappears, Gostman treats the folder as a different workspace: it starts without the old values and has to be trusted again. Workspaces made by earlier versions have no id; their values stay filed under the folder's path, **Locate** (below) moves them with the folder, and copying the folder by hand starts empty.
- A secret that has no value on this computer, for example after copying the folder to another computer, shows **No value on this computer** in the environment table. Sending a request that uses it still goes out, and the response lists the variable by name as sent empty.

The Environments dialog states the same at the bottom: the desktop app says values are kept in the system keychain or an encrypted file on this computer, and the web version says they stay in the browser.

The lock is available on environment, global and collection variables. It is not offered for folder variables or for rows that read from a secret manager. [Variables](variables.md#secret-variables) lists the keychain used on each system and what to do in the command line.

## Secret managers

A variable can read its value from a secret manager or a password manager instead of holding it. You set this up in two steps: add a connection once, then point variables at it.

![The Secret managers dialog adding a HashiCorp Vault connection named team-vault with its address, mount and KV version](../screenshots/secret-managers.webp)

The collection stores only the reference: the connection name, the path, an optional JSON field and an optional version. The connection itself, with its address and sign-in details, is kept on this computer with credentials in the system keychain, and is never part of a collection. A collection you clone cannot point your credentials at its own server.

Secret managers work in the desktop app and in the command line. In the web version the Secret managers dialog shows `Available in the desktop app and the CLI`, because the web version never sends credentials to its relay. Variables that use a reference only resolve in the desktop app and the command line. For the command line, see the secret managers entry in [Command line](cli.md) and [Secrets](ci.md#secrets) in the CI page.

### Add a connection

Open **Environments** from the header, then select **Secret managers**. Select **Add connection** and fill in:

| Field | Meaning |
| --- | --- |
| **Name** | The name variables use to refer to the connection, such as `production`. It cannot be changed after the connection is saved. |
| **Colour** | The colour of fields that read from this connection: one of six colours, or any colour from the swatch with a plus. Without a choice, one is picked from the name; the colour it will use has a dashed outline. |
| **Service** | HashiCorp Vault, AWS Secrets Manager, Azure Key Vault, Google Cloud Secret Manager, KeePassXC, 1Password, Bitwarden or Bitwarden Secrets Manager. It cannot be changed after the connection is saved. |

The other fields depend on the service. A star marks a required field. Fields that hold credentials are masked.

| Service | Fields |
| --- | --- |
| HashiCorp Vault | **Address** *, **Namespace**, **Secrets engine mount**, **KV version**, **AppRole role ID**, **Token**, **AppRole secret ID** |
| AWS Secrets Manager | **Region** *, **Access key ID** *, **Secret access key** *, **Session token**, **Address** |
| Azure Key Vault | **Address** *, **Tenant ID**, **Client ID**, **Client secret**, **Token**, **Sign-in address** |
| Google Cloud Secret Manager | **Token** *, **Project**, **Address** |
| KeePassXC | No fields. Select **Connect to KeePassXC**; see [KeePassXC](#keepassxc). |
| 1Password | **Account**, **Service account token**, **Program** |
| Bitwarden | **Master password** with **Unlock**, which fills **Session key** *; **Program**. See [Bitwarden](#bitwarden). |
| Bitwarden Secrets Manager | **Access token** *, **Server address**, **Program** |

For the password managers, **Program** is the location of their command line tool. Leave it empty and Gostman finds it on the `PATH` and in the usual install folders. Under the service, the form explains how to set each one up.

Select **Save**. The list shows each connection with its colour, the service's logo, its service, and buttons to edit (**Edit connection**) or remove (**Delete connection**) it. Deleting a connection asks for confirmation, and variables that use it stop resolving.

When you edit a connection, a credential that is already saved shows `Saved. Leave empty to keep it.`

### Try a secret

While you edit a saved connection, **Try a secret** reads a secret with that connection. Enter the **Secret path**, optionally a **JSON field** and a **Version**, then select **Test**. The result shows only whether it worked and how many characters the value has, for example `Read the secret: 24 characters`.

### Use a secret in a variable

1. Open **Environments** and select an environment.
2. On a variable's row, select the key button **Read from a secret manager**.
3. Choose the connection under **Connection**. If there is none, the dialog says to add a connection first under Secret managers.
4. Fill in **Secret path**. **JSON field** is optional. **Version** is optional.
5. Optionally select **Test**.

The path and version mean different things for each service:

| Service | Path example | Version |
| --- | --- | --- |
| HashiCorp Vault | `app/database` | Version number |
| AWS Secrets Manager | `prod/database` | Version stage |
| Azure Key Vault | `database-password` | Version id |
| Google Cloud Secret Manager | `database-password` | Version number |
| KeePassXC | `Work/API keys/Stripe`, or the entry's UUID | None |
| 1Password | `Private/Stripe` (vault/item) or `Private/Stripe/API` (vault/item/section) | None |
| Bitwarden | The item's exact name, or its ID | None |
| Bitwarden Secrets Manager | The secret's ID | None |

For the password managers the version box is hidden and the field box is called **Field**. Without a field, Gostman reads the password (for Bitwarden Secrets Manager, the value).

Select the key button again (**Type a value**) to go back to a plain value.

If the connection name on a variable does not exist on this computer, the row shows `There is no connection named "..." on this computer`, and you can add it or choose another.

### See where a value comes from

In the address bar, the request tables and the editors, a variable that reads from a secret manager is tinted with its connection's colour and has a dashed underline, so a request shows at a glance which fields come from which connection. Plain variables keep a solid underline.

![The address bar with stripe_key tinted orange for vault-prod and probe_ref tinted blue for team-1password, and the hover card of stripe_key naming vault-prod, HashiCorp Vault, the secret path and the JSON field](../screenshots/secret-origins.webp)

Hover over the variable to see where its value comes from: the connection's colour, the service's logo, the connection name and service, the secret path, and the field and version if they are set. The value itself stays masked. A variable that uses a connection that is off has a dotted, muted underline, and one whose connection does not exist on this computer is marked like an undefined variable; the hover card says which.

### Turn a connection off

A send reads only the secrets that the request and its folders use, so a service that is down stops only the requests that need it. A request with a pre-request or post-response script reads every secret of the environment, because a script can read any variable.

If a secret cannot be read, the request is not sent, and the message names the variable, the connection and the cause, for example `variable "stagingKey" could not be read from "staging-vault". While it is unavailable, you can turn the connection off under Secret managers, and variables that use it are then empty.`

Each connection in **Secret managers** has an **On** switch. Switch a connection **Off** while its service is unavailable, or so that its app stops asking you to unlock it. Its settings and saved credentials stay, so switching it **On** again is all it takes to read from it again.

![The Secret managers dialog with the connection staging-vault switched Off and team-vault On](../screenshots/secret-managers-off.webp)

While a connection is off:

- Variables that use it are empty, and **Test** says that the connection is off.
- In the environment, the connection list shows it as `staging-vault (off)`, and the variable says that it is empty until you turn the connection on.
- The request's **Timeline** has a **Secret managers** step with how many secrets were read and how long it took, and a line for each variable that was left empty.

![An environment where the variable stagingKey reads from staging-vault (off), with the note that the variable is empty](../screenshots/secret-variable-off.webp)

![The Timeline of a request: Secret managers read 1 secret, stagingKey is empty because the connection staging-vault is off, then the POST request](../screenshots/timeline-secret-managers.webp)

### Password managers

Gostman reads password managers through the same connection and reference as the secret managers. Each one has its own way of letting Gostman in.

The 1Password and Bitwarden CLIs are run without a shell. If one prints more than 1 MiB, the read fails with an error that names the CLI and the limit, and nothing is used.

#### KeePassXC

Gostman connects to KeePassXC the way its browser extension does, so KeePassXC does not have to be your system's Secret Service and your master password never reaches Gostman.

1. In KeePassXC, open the settings, go to **Browser Integration** and turn on **Enable browser integration**. The browser checkboxes are not needed.
2. Unlock the database you want to use.
3. In Gostman, add a connection with the service **KeePassXC** and select **Connect to KeePassXC**. KeePassXC asks you to name the connection; choose **Save and allow access**. The form then shows `Connected. KeePassXC knows this connection as "..."`. Select **Save**.

A reference's path is the entry's group path and title below the root group, such as `Work/API keys/Stripe`. It is case-sensitive. You can also use the entry's UUID from its **Advanced** tab in KeePassXC; dashes and braces are ignored. If two entries have the same path, Gostman asks for the UUID.

The **Field** can be:

| Field | Value |
| --- | --- |
| empty or `password` | The password |
| `username`, `title` | The user name, the title |
| `totp` | The current one-time code, read again on every send |
| any other name | The attribute `KPH: <name>` of the entry. KeePassXC shares only attributes whose names start with `KPH: `, so name the attribute `KPH: api_key` and use the field `api_key` (or `KPH: api_key`). |

- The first time Gostman reads an entry, KeePassXC asks whether to allow access. Check **Remember access to checked entries** to stop it asking for that entry.
- If the database is locked, KeePassXC asks you to unlock it and Gostman waits up to two minutes.
- KeePassXC leaves out expired entries and entries you denied access to, and searches only the database the connection was made with. Make one connection per database.
- KeePassXC 2.7.0 to 2.8.0 stops responding when an app reads an entry that has no URL, because of a bug in KeePassXC. Until it is fixed, give each entry Gostman reads a URL; any address works. If it happens, Gostman reports that KeePassXC did not answer in time, and KeePassXC has to be restarted.
- The connection works in the desktop app only, with KeePassXC 2.7.0 or later.

#### 1Password

Gostman runs the 1Password CLI (`op`), which must be installed.

- With the 1Password app: turn on **Settings → Developer → Integrate with 1Password CLI** and leave **Service account token** empty. 1Password asks you to approve access, for example with Windows Hello or Touch ID.
- For CI or without the app: fill in **Service account token**.
- **Account** is only needed when you are signed in to several accounts, for example `my.1password.com`.

The path is `vault/item` or `vault/item/section`, and the field is the field's label, such as `username`, `password` or `credential`. Names are not case-sensitive. A name with characters other than letters, digits, spaces, `-`, `_` and `.` must be given by its ID. The field `totp` reads the current one-time password.

#### Bitwarden

Gostman runs the Bitwarden CLI (`bw`), which must be installed and logged in.

1. In a terminal, run `bw login` once.
2. In the connection form, enter your master password and select **Unlock**. Gostman passes the password to `bw unlock` and keeps only the session key it returns, in the system keychain. Select **Save**.

The session lasts until you run `bw lock` or `bw logout`. The CLI keeps one session at a time, so unlocking in a terminal ends the one Gostman holds, and the other way round. When that happens, edit the connection and select **Unlock** again. To share one session with a terminal, paste the key from `bw unlock --raw` into **Session key** instead.

The path is the item's exact name or its ID. If several items have the name, Gostman lists their IDs. The field can be `password`, `username`, `notes`, `uri`, `totp` (needs Premium) or the name of a custom field. The CLI reads its local copy of the vault; when an item is not found, Gostman runs `bw sync` and looks again. Run `bw sync` yourself after changing a value elsewhere.

#### Bitwarden Secrets Manager

Gostman runs the Secrets Manager CLI (`bws`) with the access token of a machine account. Leave **Server address** empty for bitwarden.com, or set it for the EU cloud (`https://vault.bitwarden.eu`) or a self-hosted server. The path is the secret's ID, and the field is `value` (the default), `key` or `note`.

### What is stored and what is not

- Stored in the collection: the reference only.
- Stored on this computer: the connection, with credentials in the system keychain.
- Not stored: the secret values. They are read when a request is sent and cached in memory for five minutes, except one-time codes, which are read every time. They are never saved, exported or shared. If a reference cannot be read, the request is not sent.
- A folder that you have not trusted yet never resolves references.

## Cookies

Gostman keeps the cookies that responses set and sends them back to the same site on later requests. Run the **Manage cookies** command, or select **Cookies** in the status bar at the bottom of the window, to see them in the **Cookies** dialog.

![The Cookies dialog listing the session_id and locale cookies for localhost with their path and expiry](../screenshots/cookies.webp)

- The table lists **Send**, **Name**, **Value**, **Domain**, **Path**, **Expires**, **Secure**, **HttpOnly** and **SameSite** for each cookie, and the title shows the count.
- **Filter by name or domain** narrows the list.
- **Add cookie** opens a form for a cookie you write yourself, for example a session cookie you copied from a browser to reuse over a long debugging session. The edit button on a row opens the same form with the cookie's values. Saving applies from the next send; nothing else has to be restarted. Cookies you add or change are stored with the others, in the app's storage on the desktop and in the browser's storage in the web app.
- The **Send** checkbox on a row switches a cookie off without deleting it. A cookie that is off stays in the list, is not sent and is not visible to scripts (`pm.cookies`, `insomnia.cookies`), and it stays off after you close the app. A response that sets a cookie with the same name, domain and path replaces it with the new, switched-on cookie. Gostman versions that do not have the checkbox keep sending it.
- The delete button on a row removes one cookie. **Clear all** removes every cookie.

The form checks the cookie before it saves it, so what you see is what is sent:

- The name uses the characters RFC 6265 allows in a cookie name (no spaces, commas, semicolons or quotes). The value cannot contain a semicolon, a double quote, a backslash or a control character, and the name and value together are at most 4096 bytes.
- The domain is a host name or an IP address, with no scheme, port or path; a leading dot is dropped. **Host only** sends the cookie to that exact host. Clear it for a cookie that should also go to subdomains (this needs a domain with a dot, as in `example.com`; an IP address or a name like `localhost` is always host only). The path starts with `/`; empty means `/`.
- **Expires** empty makes a session cookie, which is kept until you delete it or clear all. A date in the past is refused, because the cookie would be dropped at once.
- A name that starts with `__Host-` must be Secure, host only and have the path `/`, and one that starts with `__Secure-` must be Secure, as browsers require. The form refuses a cookie that breaks this and says which rule.
- **SameSite** (Lax, Strict, None) is stored and shown, but not enforced: Gostman sends requests you ask for, not cross-site navigations. `None` without **Secure** shows a warning because browsers reject that combination; Gostman still sends the cookie.
- A **Secure** cookie is sent to `https` addresses only.

Share links never include cookies.

Two switches in a request's **Settings** tab change this for one request: clear **Send cookies from the cookie jar** to send it without stored cookies, and clear **Store cookies the response sets** to keep the jar unchanged. The response still lists the cookies the server set. Both switches are saved with the request and are honoured by `gostman run`.

## Network settings

Network settings sets the proxy and certificates used when the desktop app sends requests: HTTP, GraphQL, gRPC, WebSocket, MQTT, raw TCP, server-sent events, MCP over HTTP and OAuth 2 token requests. Run the **Network settings** command from the command palette, or select **Network** in the status bar at the bottom of the window.

![The Network settings dialog with a custom proxy, hosts that bypass it and a CA certificate picker](../screenshots/network.webp)

Network settings are desktop only. In the web version the dialog shows `Available in the desktop app`: requests from the web version go through the hosted relay, which cannot use a proxy or certificates from your machine. To use them from the web version, run [`gostman relay`](cli.md#local-relay-for-the-web-app) with `--cacert`, `--client-cert` or `--proxy` and choose the local relay.

Change the settings, then select **Save**. If something is invalid, the dialog shows the error and stays open; **Cancel** discards your changes.

Gostman connects only where you send a request. An HTML response in Preview loads no images, styles or fonts from other addresses until you choose **Load remote images**, which loads images from `https` addresses only, so a page cannot reveal your IP address or reach devices on your network (see [Body views](requests-and-responses.md#body-views)). `{{$file(...)}}` and file attachments never read from network shares, so a collection cannot make Windows send your sign-in to another computer (see [Reading files](variables.md#reading-files)).

### Proxy

Under **Proxy**, **Mode** has four options:

| Mode | Effect |
| --- | --- |
| **Use the system proxy** | Uses the system proxy. This is the default. |
| **No proxy** | Sends requests directly. |
| **Custom proxy** | Sends requests through the proxy you enter. |
| **PAC script** | Asks a proxy auto-config script, at the address you enter, which proxy to use for each address. |

With **Custom proxy**, **Proxy address** appears, for example `http://user:password@proxy.example.com:8080`. The scheme can be `http`, `https`, `socks5` or `socks5h`. An address without a scheme is treated as `http://`. Gostman sends the host name to a SOCKS proxy for both `socks5` and `socks5h`, so the proxy does the name lookup. **Sign in to the proxy** picks how Gostman answers a proxy that asks for a sign-in (`407`). **None** sends the user name and password of the address as Basic, if it has them. **Negotiate (Kerberos)** answers with a Kerberos ticket for `HTTP/<proxy host>`, using the same sign-in as the Kerberos auth type; the address then carries no password, or a user name and password to use instead of your own ticket. **NTLM** answers with the user name and password of the address, written `http://DOMAIN\user:password@proxy.example.com:8080` (`user@domain` works too); it never uses the identity you are signed in to Windows with. Negotiate and NTLM work with `http` and `https` proxy addresses and for both kinds of target: a plain `http://` request is sent through the proxy with its `Proxy-Authorization` header, an `https://` request, a gRPC call or a WebSocket gets a `CONNECT` tunnel, and the steps of a multi-step sign-in run on one connection. NTLM needs a custom proxy address; Negotiate also works with a PAC script and the system proxy. Neither works through a SOCKS proxy. An older saved setting that turned on Negotiate keeps working.

With **PAC script**, the script is fetched once and kept for five minutes (at most 1 MB, in 10 seconds), and `FindProxyForURL` is run for every request with the usual helpers: `isPlainHostName`, `dnsDomainIs`, `localHostOrDomainIs`, `isResolvable`, `isInNet`, `dnsResolve`, `myIpAddress`, `dnsDomainLevels`, `shExpMatch`, `weekdayRange`, `dateRange`, `timeRange`, `isResolvableEx`, `isInNetEx`, `dnsResolveEx`, `myIpAddressEx` and `sortIpAddressList`. The first `PROXY`, `HTTPS` or `DIRECT` answer is used, unless a `PROXY` or `SOCKS` entry does not accept a connection within two seconds: then the next entry is used, and the last one is used as it is. A script that fails to load, does not finish or answers with something else is an error that names the script.

With the system proxy, a custom one or a PAC script, **Bypass for hosts** takes a comma-separated list such as `localhost, *.internal.example.com`. Requests to these hosts skip the proxy. A leading `*` matches any host that ends with the rest of the pattern, a `*` anywhere else matches any run of characters, such as `10.*` or `10.0.*.*`, a leading `.` matches the domain and its subdomains, `<local>` matches names without a dot, a suffix never matches an IP address, and an address range such as `10.0.0.0/8` matches the addresses inside it. gRPC, WebSocket, MQTT and raw TCP connections reach the proxy with an HTTP `CONNECT` tunnel, or through SOCKS5.

The system proxy is read from `HTTPS_PROXY`, `HTTP_PROXY`, `ALL_PROXY` and `NO_PROXY` first, then from the operating system: the Internet Settings of Windows (a fixed proxy or a PAC address) or `scutil --proxy` on macOS. On Linux the desktop comes first: GNOME (`gsettings list-recursively org.gnome.system.proxy`: manual proxies, the PAC address and the ignored hosts), then KDE (`~/.config/kioslaverc`, or `$XDG_CONFIG_HOME/kioslaverc`; KDE goes first when `XDG_CURRENT_DESKTOP` names it), and the environment variables apply when the desktop has no proxy turned on. Automatic detection (WPAD) is not supported. The result is kept for 30 seconds, and the decision names where it came from, for example `taken from the GNOME settings`.

### Proxy for one request or folder

A request or a folder can set its own proxy, so one collection can talk to a staging API through a corporate proxy and to a local server directly. Open the request's **Settings** tab, or a folder's **Settings** and its **Network** tab, and choose **Proxy**: **Inherit** (the default), **System proxy**, **No proxy**, **Custom proxy** or **PAC script**. The address and the bypass list accept variables, for example `{{proxyUrl}}`, so each environment can use its own proxy. A variable that is not defined is an error that names it.

The nearest setting wins:

1. the `--proxy` flag of the command line
2. the request
3. its folders, the innermost first
4. the `network` section of `gostman.yaml`
5. the app's Network settings (desktop)
6. `HTTPS_PROXY` and `HTTP_PROXY`, then the operating system's proxy

A request or folder that chooses **No proxy** stops the search for itself and everything below it. HTTP, GraphQL, server-sent events, gRPC, gRPC-Web, MCP over HTTP and OAuth 2 token requests follow the same rule, and the OAuth 2 token request uses the proxy of the request or folder that holds the auth. WebSocket, Socket.IO, GraphQL over WebSocket, MQTT and raw TCP connections follow the same rule: the connection is opened through the proxy that wins for that request, and the session log and the toolbar of the WebSocket tab say which one. The web app cannot do this, because the browser opens WebSocket connections itself; it says so in the log when a proxy is set. A proxy cannot carry UDP. A UDP request is refused, with a message that names the proxy, when a proxy set on the request, a folder, the workspace or the `--proxy` flag would apply to it; choose **No proxy** or add the host to the bypass hosts to send it directly. When only the app's Network settings or the system proxy would apply, the datagram is sent directly and the Timeline says `direct, UDP cannot go through a proxy`.

The response says which proxy was used and why: the **Timeline** tab shows a sentence such as `through the proxy http://proxy.corp:3128, with NTLM sign-in, set on the folder Payments` (and, when the proxy answers `407`, which sign-in it refused), and a response that went through a proxy shows it next to the status. `gostman send --json` and the run report carry the same sentence in a `proxy` field, with the level that set it, the address and the bypass entry that matched. Passwords in a proxy address are shown as `xxxxx` everywhere, including the Timeline, the CLI, exported curl commands (`-x`, `--noproxy`, `--proxy-ntlm` or `--proxy-negotiate`, with the password as an environment variable) and what a coding agent reads over MCP.

**Test proxy** under the fields sends nothing to your API. It connects to the proxy, answers its sign-in challenge and opens a tunnel to the address you type, then says whether the proxy can be reached, whether it wants a login (`407`), whether the login was refused (the message names the sign-in that was tried and the ones the proxy asks for), whether the tunnel opened and how long each step took.

A proxy that a request or folder sets sends your traffic somewhere, so it follows the same rule as scripts and files. A restricted folder (one you did not create and have not trusted) does not apply the proxy of its requests and folders, and the Timeline and the Settings tab say so. Imports never bring a proxy: Postman, Insomnia, Bruno and Gostman files lose it and the import result says so. A coding agent over MCP cannot set a proxy, and sees a saved one with the password masked. The hosted web app and a server started with `gostman serve` refuse it, because anyone who can open the page could point the server at any proxy; the **Proxy** fields say so there. The desktop app and `gostman relay` apply it.

### Certificates

Under **Certificates**:

- **CA certificate**: choose a PEM or DER file with **Choose**. Its certificates are trusted in addition to the system's. The clear button removes it.
- **Client certificate host**, **Certificate**, **Private key** and **Passphrase**: select **Add client certificate** to add a row. Enter the host, then choose the certificate file and, for a PEM certificate, the private key file.

A certificate can be:

- a PEM certificate with a PEM key file;
- a PEM file that holds both the certificate and the key, with no key file;
- a PFX or P12 file (PKCS#12), with no key file. Files written by current OpenSSL (AES) and older ones (3DES, RC2) are both read.

A key or PFX file protected by a passphrase needs the passphrase in the row. Encrypted PEM keys can be PKCS#8 (`BEGIN ENCRYPTED PRIVATE KEY`, AES or 3DES) or the older OpenSSL format (`Proc-Type: 4,ENCRYPTED`). The passphrase is kept in the system keychain, never in Gostman's data file, an export or a collection; the field then shows `Saved in the keychain`, and the clear button next to it forgets it. **Delete all data** removes it too.

A client certificate is presented only to its host; use `*.example.com` to cover subdomains. A row without a host, a file that cannot be read or a wrong passphrase is rejected when you save, with the reason.

Use **Remove certificate** to delete a row.

### Name resolution

**Host overrides** in Network settings send a host to a fixed address without touching DNS or the hosts file, as `curl --resolve` does. Write one per line as `host:port:address`, for example `api.example.com:443:203.0.113.10`; `*` as the port matches any port, and an IPv6 address may be written in brackets. The request keeps its original URL and `Host` header, and TLS still verifies the certificate against the host name. Later lines win over earlier ones. **IP version** limits connections to IPv4 or IPv6; with a host that has no address of that kind, the request fails with a connection error.

The overrides apply to direct connections. With a proxy, the connection to the proxy is what they affect. The web app cannot use them: its relay refuses private addresses and has no per-user settings.

### Network settings for a collection

A workspace folder can carry its own proxy and certificates in the `network` section of `gostman.yaml`, so everyone who opens the collection gets them. Paths are relative to the folder and cannot leave it. Write the section by hand:

```yaml
network:
  proxy: http://proxy.corp.example:3128
  noProxy: localhost, *.internal.example.com
  ca: certs/corp-root.pem
  certificates:
    - host: api.example.com
      cert: certs/client.p12
    - host: "*.mtls.example.com"
      cert: certs/client.pem
      key: certs/client-key.pem
  resolve:
    - api.example.com:443:203.0.113.10
  ipVersion: 4
```

| Field | Effect |
| --- | --- |
| `proxy` | a proxy address as above, `system` for the system proxy, `pac:<address>` for a PAC script, or `none` to send directly |
| `noProxy` | hosts that skip the proxy, added to the ones in Network settings |
| `ca` | a PEM or DER file trusted in addition to the system's and Network settings' |
| `certificates` | client certificates by host, in the same formats as above; they are tried before the ones in Network settings |
| `resolve` | host overrides as `host:port:address`, added to the ones in Network settings; see [Name resolution](#name-resolution) |
| `ipVersion` | `4` or `6` to connect over that IP version only |

Never put a passphrase in `gostman.yaml`. In the desktop app, **Network settings** lists the collection's section under **This collection (gostman.yaml)**, with a **Passphrase** field for each certificate that keeps the passphrase in the system keychain for this folder. In the command line, pass `--client-cert-pass-env`.

A folder you did not create opens as restricted, and its `network` section is not applied until you trust the folder: before that, the folder cannot make Gostman read files or send traffic through a proxy it names. **This collection (gostman.yaml)** says whether the section is applied, and shows why when a file cannot be read.

### In the command line

The command line does not read the desktop settings. `gostman run`, `send`, `load` and `mcp` take the same proxy and certificates as flags: `--cacert`, `--client-cert` with `--client-key`, as `host=cert,key` or `host=file.p12`, `--client-cert-pass-env NAME` for passphrases, `--proxy` and `--noproxy`, `--resolve host:port:address` (repeatable) and `-4` or `-6`. `--proxy` also takes `pac:<address>`, `system` and `none`, and wins over a proxy set on a request or folder. Without `--proxy` they use the proxy of the request or folder, then the `HTTPS_PROXY`, `HTTP_PROXY` and `NO_PROXY` environment variables, then the operating system's. A workspace folder's `network` section is applied as well, and the flags win over it. See [Proxies and certificates](ci.md#proxies-and-certificates).

## Simulating a slow or flaky network

Network conditions make the Go engine behave as if the request travelled over a worse link than yours. They are applied in the engine's connection layer, so they work the same in the desktop app, the web app's local relay, `gostman run`, `send` and `flow run`, and the frontend only passes the setting. Use them to see how an app copes with a slow phone connection, a dropped request or no network at all, without throttling the whole computer.

| Preset | Latency per round trip | Download | Upload | Dropped |
| --- | --- | --- | --- | --- |
| Fast 3G | 563 ms | 1440 kbit/s | 675 kbit/s | none |
| Slow 3G | 2000 ms | 400 kbit/s | 400 kbit/s | none |
| High latency | 800 ms | unlimited | unlimited | none |
| Flaky | 150 ms | 2000 kbit/s | 1000 kbit/s | 20% |
| Offline | none | none | none | every request fails at once |

The 3G presets use the values of Chrome DevTools and Lighthouse. **Custom** sets the latency (0 to 60000 ms), the download and upload speed (0 to 1000000 kbit/s, 0 means unlimited) and the share of requests dropped (0 to 100%). **No simulation** switches it off where an outer level turned it on.

What each number does:

- **Latency** is added to every round trip: the DNS lookup, the TCP connect, each TLS handshake step, and the wait between sending the request and the first byte coming back. A request on a new HTTPS connection therefore pays it several times, and a request on a reused connection pays it once. The Timeline shows the added time inside the DNS, Connect, TLS, TTFB and Download phases, so the phases are slower than the real network.
- **Download** and **Upload** limit how fast the response is read and the request is written. A 50 KB response at 100 kbit/s takes about four seconds on top of the latency. Requests that run at the same time share one link, so ten parallel requests each get a tenth of the speed, as they would on a real connection.
- **Dropped** is decided once per request, and again for each redirect it follows. Half of the dropped requests are refused before anything is sent, the other half are reset after the request was sent, so a check that a retry is safe sees both. A request that was dropped fails with a clear message, for example `Simulated connection reset: the network conditions drop 20% of requests.`, and its response carries `simulated.dropped`.
- **Offline** fails the request at once with `Simulated offline: the network conditions are set to Offline, so nothing was sent.` Nothing is resolved, connected or sent.
- A request that runs out of time while a simulation was on says so in its timeout message, so a slow simulated link is not mistaken for a slow server.

### Where to set it

The nearest setting wins: a run override, then the request, then its folders from the inside out, then the collection.

- **A request**: the **Network** setting on its Settings tab. **Inherit** is the default.
- **A folder or collection**: the **Network** tab of its settings; every request below inherits it. See [Folder and collection settings](folder-settings.md).
- **A run**: the **Network** control of the Run requests dialog (**Saved settings** by default) and the `--network`, `--latency`, `--down`, `--up`, `--drop-rate` and `--seed` flags of `gostman run`, `flow run` and `send`. See [Simulating a network in the command line](cli.md#simulating-a-network).

Saved settings are kept in the YAML files:

```yaml
conditions:
  preset: custom
  latencyMs: 500
  downKbps: 100
  dropRate: 10
```

`preset` is `none`, `fast3g`, `slow3g`, `latency`, `flaky`, `offline` or `custom`; the numbers are read only for `custom`. A request keeps the block under `options:`; a folder keeps it in `folder.yaml` and the collection in `gostman.yaml`. Gostman exports and share links carry it with the request or folder.

### How you can tell it was on

A response that went through a simulation shows a **Simulated: Slow 3G** badge next to its status. Its tooltip names the numbers and how much time the simulation added. The Timeline tab opens with a **Simulated network** row: the preset, the time added, what was dropped, and the seed. The JSON that `gostman send` prints has the same facts in a `simulated` object (`preset`, `latencyMs`, `downKbps`, `upKbps`, `dropRate`, `offline`, `addedMs`, `dropped`, `seed`).

### Which protocols it covers

| Protocol | Simulated |
| --- | --- |
| REST and other HTTP requests, over HTTP/1.1 and HTTP/2 | Yes, including redirects (each hop is a round trip with its own drop roll) and requests through a proxy (the link to the proxy is simulated) |
| GraphQL queries and mutations | Yes, they are HTTP requests |
| Server-sent events | Yes: latency and speed apply while the stream is read, and a drop resets the connection before the first event; there is no Timeline for a stream, so the badge and the `simulated` object carry the numbers |
| gRPC, gRPC-Web and Connect | Yes, on the connection and the HTTP/2 or HTTP/1.1 exchange |
| Remote MCP servers over HTTP | Yes |
| WebSocket, Socket.IO, GraphQL subscriptions over WebSocket, raw TCP and UDP, NATS, local `stdio:` MCP servers | No: these connect outside the request options, so the setting is not offered for them |
| Hosted proxy of the web app | Yes, inside its 30 second limit (see below) |
| Load tests and monitors | No, on purpose (see below) |

### Limits and decisions

- **Random drops can be repeated.** Every drop is drawn from one seeded sequence. `--seed 42` gives the same drops in the same order every time; without it the command prints the seed it chose, so a failure can be repeated. The sequence is shared by parallel requests, so with `--parallel` the order in which they ask decides who is dropped.
- **The hosted web app** accepts the setting, but the simulated link is the one between the proxy and the target, not between your browser and the proxy, and the proxy still ends every request after 30 seconds. A request that needs longer because of the simulation times out and says so. Run Gostman locally (the desktop app, or `gostman relay`) to simulate a longer or browser-side delay. See [Limits of the web version](getting-started.md#limits-of-the-web-version).
- **Load tests ignore it.** `gostman load` and the load test dialog measure the target, and added delay or drops would measure the simulation instead. They run with the simulation off whatever the request or its folders say.
- **Monitors refuse it.** A monitor sends its requests with the simulation off, and `gostman run --every` exits with status 2 when given a network flag, because simulated drops would show up as real failures in the history and in notifications.
- **The delay is not exact.** Waits are timed on the computer's clock, so a result can be a few milliseconds off. The simulation delays and paces what the connection carries; it does not model packet loss inside a connection, congestion or jitter.
