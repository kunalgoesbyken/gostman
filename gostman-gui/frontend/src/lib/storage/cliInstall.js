import { GO_MODULE, HOMEBREW_TAP, SCOOP_BUCKET_URL, docsUrl } from '../siteLinks'

export const HOMEBREW_CLI_COMMAND = `brew install ${HOMEBREW_TAP}/gostman-cli`
export const SCOOP_BUCKET_COMMAND = `scoop bucket add gostman ${SCOOP_BUCKET_URL}`
export const SCOOP_CLI_COMMAND = 'scoop install gostman-cli'
export const GO_INSTALL_COMMAND = `go install ${GO_MODULE}/cmd/gostman@latest`

const CLI_COMMANDS = {
  macos: HOMEBREW_CLI_COMMAND,
  windows: `${SCOOP_BUCKET_COMMAND}; ${SCOOP_CLI_COMMAND}`,
}

export const cliInstallCommand = (os) => CLI_COMMANDS[os] ?? GO_INSTALL_COMMAND

export const CLI_DOWNLOADS_URL = docsUrl('getting-started#install-the-command-line')

export const DESKTOP_DOWNLOADS_URL = docsUrl('getting-started#install-the-desktop-app')
