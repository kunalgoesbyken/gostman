//go:build !windows

package childproc

import (
	"os/exec"
	"syscall"
)

type Tree struct {
	process *exec.Cmd
}

func (t *Tree) Contain(command *exec.Cmd) {
	command.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
}

func (t *Tree) Adopt(command *exec.Cmd) error {
	t.process = command
	return nil
}

func (t *Tree) Kill() {
	if t.process == nil || t.process.Process == nil {
		return
	}
	if syscall.Kill(-t.process.Process.Pid, syscall.SIGKILL) != nil {
		t.process.Process.Kill()
	}
}
