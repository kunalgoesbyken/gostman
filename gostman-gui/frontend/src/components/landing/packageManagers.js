import { GO_INSTALL_COMMAND, HOMEBREW_CLI_COMMAND, INSTALL_PS1_COMMAND, INSTALL_SH_COMMAND, SCOOP_BUCKET_COMMAND, SCOOP_CLI_COMMAND, TUI_COMMAND } from "../../lib/storage/cliInstall"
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

const OPEN_COLLECTION = [BLANK, muted("Then, in a folder with a collection"), command(TUI_COMMAND)]

export const TUI_INSTALLS = [
  {
    id: "homebrew",
    label: "Homebrew",
    os: "macos",
    lines: [command(HOMEBREW_CLI_COMMAND), ...OPEN_COLLECTION],
  },
  {
    id: "scoop",
    label: "Scoop",
    os: "windows",
    lines: [command(SCOOP_BUCKET_COMMAND), command(SCOOP_CLI_COMMAND), ...OPEN_COLLECTION],
  },
  {
    id: "script",
    label: "Script",
    os: "linux",
    lines: [muted("macOS, Linux"), command(INSTALL_SH_COMMAND), BLANK, muted("Windows, in PowerShell"), command(INSTALL_PS1_COMMAND), ...OPEN_COLLECTION],
  },
  {
    id: "go",
    label: "Go",
    lines: [command(GO_INSTALL_COMMAND), ...OPEN_COLLECTION],
  },
]

export const packageManagerFor = (os, installs = PACKAGE_MANAGERS) => installs.find((install) => install.os === os) ?? installs[0]
