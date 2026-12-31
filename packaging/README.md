# Packaging

| Manager | Where the live files are | How they stay current |
| --- | --- | --- |
| Homebrew | The tap repo [`kunalgoesbyken/homebrew-tap`](https://github.com/kunalgoesbyken/homebrew-tap): cask `gostman` and formula `gostman-cli`. Users: `brew install --cask kunalgoesbyken/tap/gostman` and `brew install kunalgoesbyken/tap/gostman-cli` | The `packages` job of `.github/workflows/build-release.yml` runs the tap's own `update.sh` after each release, and the tap runs it every 3 hours too. Nothing is bumped by hand. |
| Scoop | The bucket repo [`kunalgoesbyken/scoop-gostman`](https://github.com/kunalgoesbyken/scoop-gostman): `gostman` and `gostman-cli`. Users: `scoop bucket add gostman https://github.com/kunalgoesbyken/scoop-gostman`, then `scoop install gostman` | The bucket has its own `update.sh`, run by the same job and the same schedule. |
| winget | `winget/manifests/...` in this folder | Not live yet. The package is pending review in a pull request to `microsoft/winget-pkgs` (#457989). Until it merges, `winget install` finds nothing, so it is not listed as an install method in the docs. After each release the `winget` job of `.github/workflows/build-release.yml` runs `scripts/update-winget-manifest.sh`, which writes the manifest of the new version from the published `SHA256SUMS` and attaches it to the run as the `winget-manifest` artifact. Submitting it to `microsoft/winget-pkgs` stays manual because that needs a fork and a token that do not exist: update the pull request while it is pending, open a new one after it merged (`komac` or `wingetcreate` can do both), and copy the artifact into this folder. Run the script by hand with `bash scripts/update-winget-manifest.sh <version> <SHA256SUMS file>`. |
| MCP Registry | `mcp/server.json` (the listing) and `mcp/manifest.json` (the bundle) in this folder | `scripts/build-mcp-bundle.sh` packs the command line for macOS, Windows and Linux into `gostman-mcp.mcpb`, which is published with the release. The `mcp-registry` job then lists that version as `io.github.kunalgoesbyken/gostman`. A published version cannot be changed. |

The Homebrew and Scoop files used to be copied into this folder. The copies were never bumped, so they were removed: the tap and the bucket are the only source for those two.

If the `packages` job fails, the release run turns red and its summary says what to do, while the release and the container images stay published. Both repositories catch up on their own within 3 hours. To update them right away, run `gh workflow run update.yml` in each. The hashes come from the `SHA256SUMS` of the latest release, and `update.sh` stops when one is missing.

## Release files and the signing key

`release-assets.txt` is the list of every file a release holds. The `release` job uploads the release as a draft and publishes it only when the draft holds exactly these files, so a published release is a complete one. The desktop updater (`gostman-gui/internal/updates/plan.go`), the install scripts, the winget and MCP files and the download buttons name some of them; CI (`.github/scripts/release-assets-check.sh`) fails when one of those names is not in the list. A new release file is added to the list in the same change that produces it.

`gostman-gui/release-key.pub` holds the public key that every installed app, `scripts/install.sh`, `scripts/install.ps1` and `action.yml` trust; the private key is the secret `RELEASE_SIGNING_KEY` of the GitHub environment `release`, which only workflow runs on `main` can read. `PACKAGE_REPOS_TOKEN`, which updates the Homebrew tap and the Scoop bucket, belongs in the same environment. Keep an offline copy of the private key: losing it ends automatic updates the same way a leak does. Today the file holds one key, one base64 line. The apps read every line and accept a release signed with any of them. The release job accepts a secret that matches any line of the file, and CI compares the installers with the first line, so the file may later hold one key per line with the signing key first.

Apps built before the release that reads every line (`parseKeys` and `verifySigned` in `gostman-gui/internal/updates/signature.go`) reject releases signed with another key, and their users must install by hand. Rotation therefore starts after a release with that change has reached the installed apps:

1. Add the new public key on a second line and release, still signed with the old key.
2. When most installed apps have updated, move the new key to the first line, put the new private key into `RELEASE_SIGNING_KEY`, and update the PEM in `scripts/install.sh`, `scripts/install.ps1` and `action.yml` to the first line (CI checks this).
3. Remove the old line in a later release.

Do not add a second line before the release that reads every line has shipped: an app built from older code cannot read a file with two lines and refuses every update.
