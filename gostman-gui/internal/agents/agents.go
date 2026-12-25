package agents

import (
	"errors"

	"github.com/kunalgoesbyken/gostman/agent"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/collection"
)

var (
	errNeedsFolderWorkspace = errors.New("open a workspace folder to allow hosts for its agents")
	errWorkspaceChanged     = errors.New("the open workspace is not the one the list was read from; reopen Agent activity and try again")
)

func (s *Agents) AgentActivity(addresses []string) (agent.Activity, error) {
	folder := s.coll.OpenFolder()
	if folder == nil {
		return agent.ReachOf(addresses), nil
	}
	return agent.ActivityOf(folder, addresses)
}

func (s *Agents) agentApprovals(workspace string) (agent.Approvals, error) {
	folder := s.coll.OpenFolder()
	if folder == nil {
		return agent.Approvals{}, errNeedsFolderWorkspace
	}
	if folder.Root() != workspace {
		return agent.Approvals{}, errWorkspaceChanged
	}
	return agent.OpenApprovals(appdata.Dir, workspace), nil
}

func (s *Agents) AllowAgentHost(workspace, host string) error {
	approvals, err := s.agentApprovals(workspace)
	if err != nil {
		return err
	}
	return approvals.Allow(host)
}

func (s *Agents) RevokeAgentHost(workspace, host string) error {
	approvals, err := s.agentApprovals(workspace)
	if err != nil {
		return err
	}
	return approvals.Revoke(host)
}

type Agents struct {
	coll *collection.Collection
}

func New(coll *collection.Collection) *Agents {
	return &Agents{coll: coll}
}
