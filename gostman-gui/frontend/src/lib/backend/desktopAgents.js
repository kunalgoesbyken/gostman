import { AgentActivity, AllowAgentHost, RevokeAgentHost } from '../../../wailsjs/go/main/App'

export const desktopAgents = {
  activity: (addresses) => AgentActivity(addresses),
  allowHost: (workspace, host) => AllowAgentHost(workspace, host),
  revokeHost: (workspace, host) => RevokeAgentHost(workspace, host),
}
