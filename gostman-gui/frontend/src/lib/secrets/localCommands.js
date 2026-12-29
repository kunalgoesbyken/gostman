import { isLocalCommand, trimAsciiSpace } from '../mcp/mcp'
import { parseVariableMap, substitutePlaceholders } from '../variables/placeholders'
import { isSentRow, parseRows } from '../request/rows'
import { watchForLeaving } from '../storage/leaveWorkspace'
import { LOCAL_COMMAND_TEXT } from './localCommandsText'

export { LOCAL_COMMAND_TEXT }

const approved = new Set()

function describeCommand(request, variablesJSON) {
  const variables = parseVariableMap(variablesJSON) || new Map()
  const substitute = (text) => substitutePlaceholders(text, variables)
  return {
    line: substitute(trimAsciiSpace(request.url)),
    environment: parseRows(request.headers).filter(isSentRow).map(({ key, value }) => `${substitute(key)}=${substitute(value)}`),
  }
}

const approvalKey = ({ line, environment }) => JSON.stringify([line, environment])

export const needsApproval = (backend, request, variablesJSON) => (
  Boolean(backend.runsLocalCommands) && isLocalCommand(request) && !approved.has(approvalKey(describeCommand(request, variablesJSON)))
)

export function askToRun(showConfirm, request, variablesJSON) {
  const command = describeCommand(request, variablesJSON)
  const hasLeft = watchForLeaving()
  return new Promise((resolve) => {
    const run = () => {
      approved.add(approvalKey(command))
      resolve(!hasLeft())
    }
    showConfirm(LOCAL_COMMAND_TEXT.title, LOCAL_COMMAND_TEXT.message(command), run, () => resolve(false), 'default', LOCAL_COMMAND_TEXT.confirm)
  })
}
