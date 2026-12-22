# Packaging

| Manager | Where the live files are | How they stay current |
| --- | --- | --- |
| Homebrew | The tap repo [`kunalgoesbyken/homebrew-tap`](https://github.com/kunalgoesbyken/homebrew-tap): cask `gostman` and formula `gostman-cli`. Users: `brew install --cask kunalgoesbyken/tap/gostman` and `brew install kunalgoesbyken/tap/gostman-cli` | The `packages` job of `.github/workflows/build-release.yml` runs `scripts/update-package-repos.sh` after each release, and the tap has its own scheduled update. Nothing is bumped by hand. |
| Scoop | The bucket repo [`kunalgoesbyken/scoop-gostman`](https://github.com/kunalgoesbyken/scoop-gostman): `gostman` and `gostman-cli`. Users: `scoop bucket add gostman https://github.com/kunalgoesbyken/scoop-gostman`, then `scoop install gostman` | Same script and job. |
| winget | `winget/manifests/...` in this folder | Not live yet. The package is pending review in a pull request to `microsoft/winget-pkgs` (#457989). Until it merges, `winget install` finds nothing, so it is not listed as an install method in the docs. After each release the `winget` job of `.github/workflows/build-release.yml` runs `scripts/update-winget-manifest.sh`, which writes the manifest of the new version from the published `SHA256SUMS` and attaches it to the run as the `winget-manifest` artifact. Submitting it to `microsoft/winget-pkgs` stays manual because that needs a fork and a token that do not exist: update the pull request while it is pending, open a new one after it merged (`komac` or `wingetcreate` can do both), and copy the artifact into this folder. Run the script by hand with `bash scripts/update-winget-manifest.sh <version> <SHA256SUMS file>`. |

The Homebrew and Scoop files used to be copied into this folder. The copies were never bumped, so they were removed: the tap and the bucket are the only source for those two.

If the `packages` job fails, the release run turns red and its summary says what to do, while the release and the container images stay published. Fix the cause and run `scripts/update-package-repos.sh <version> <tap clone> <bucket clone>` by hand.
