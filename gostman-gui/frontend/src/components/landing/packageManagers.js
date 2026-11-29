import { GO_INSTALL_COMMAND, HOMEBREW_CLI_COMMAND, SCOOP_BUCKET_COMMAND, SCOOP_CLI_COMMAND } from "../../lib/storage/cliInstall"
import { HOMEBREW_TAP } from "../../lib/siteLinks"
import { BLANK, command, muted } from "./terminalLines"

const APP = muted("Desktop app")
const CLI = muted("Command line")

export const PACKAGE_MANAGERS = [
  {
    id: "homebrew",
    label: "Homebrew",
    os: "macos",
    lines: [APP, command(`brew install --cask ${HOMEBREW_TAP}/gostman`), BLANK, CLI, command(HOMEBREW_CLI_COMMAND)],
  },
  {
    id: "scoop",
    label: "Scoop",
    os: "windows",
    lines: [command(SCOOP_BUCKET_COMMAND), BLANK, APP, command("scoop install gostman"), BLANK, CLI, command(SCOOP_CLI_COMMAND)],
  },
  {
    id: "aur",
    label: "AUR",
    os: "linux",
    lines: [muted("Desktop app, community package"), command("yay -S gostman-bin")],
  },
  {
    id: "go",
    label: "Go",
    lines: [CLI, command(GO_INSTALL_COMMAND)],
  },
]

export const packageManagerFor = (os) => PACKAGE_MANAGERS.find((install) => install.os === os) ?? PACKAGE_MANAGERS[0]
