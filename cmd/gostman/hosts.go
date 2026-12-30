package main

import (
	"bufio"
	"errors"
	"fmt"
	"os"
	"strings"

	"github.com/kunalgoesbyken/gostman/agent"
	"github.com/kunalgoesbyken/gostman/responses"
	"github.com/kunalgoesbyken/gostman/runner/report"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	allowAction  = "allow"
	revokeAction = "revoke"
)

var errAllowNeedsTerminal = errors.New("allow needs a terminal: the approval has to come from a person, so run it from an interactive shell with input and output not redirected")

func confirmed(stdout *os.File, question string) bool {
	fmt.Fprintf(stdout, "%s [y/N] ", question)
	answer, _ := bufio.NewReader(os.Stdin).ReadString('\n')
	return strings.HasPrefix(strings.ToLower(strings.TrimSpace(answer)), "y")
}

func listHosts(stdout *os.File, approvals agent.Approvals) int {
	allowed, _ := approvals.Allowed()
	refused := approvals.Refused()
	if len(allowed) == 0 && len(refused) == 0 {
		fmt.Fprintln(stdout, "No host has been refused to an agent or allowed here for this workspace.")
		return exitPassed
	}
	if len(allowed) > 0 {
		fmt.Fprintln(stdout, "Allowed here:")
		for _, host := range allowed {
			fmt.Fprintf(stdout, "  %s\n", report.Printable(host))
		}
	}
	if len(refused) > 0 {
		fmt.Fprintln(stdout, "Refused to an agent (allow one with: gostman hosts allow <host>):")
		for _, host := range refused {
			fmt.Fprintf(stdout, "  %s\n", report.Printable(host))
		}
	}
	return exitPassed
}

func hostsCommand(arguments []string, stdout, stderr *os.File) int {
	if asksForHelp(arguments) {
		return exitHelp
	}
	action := ""
	if len(arguments) > 0 && (arguments[0] == allowAction || arguments[0] == revokeAction) {
		action, arguments = arguments[0], arguments[1:]
	}
	wanted := 0
	if action != "" {
		wanted = 1
	}
	if len(arguments) < wanted || len(arguments) > wanted+1 {
		return misuse(stderr, "use: gostman hosts [allow <host> | revoke <host>] [workspace folder]")
	}
	root := currentFolder
	if len(arguments) == wanted+1 {
		root = arguments[wanted]
	}
	files, err := workspace.Open(root)
	if err != nil {
		return complain(stderr, err)
	}
	approvals := agent.OpenApprovals(responses.DataFolder(), files.Root())
	switch action {
	case allowAction:
		return allowHost(stdout, stderr, approvals, arguments[0], files.Root())
	case revokeAction:
		if err := approvals.Revoke(arguments[0]); err != nil {
			return complain(stderr, err)
		}
		fmt.Fprintf(stdout, "Revoked %s.\n", arguments[0])
		return exitPassed
	}
	return listHosts(stdout, approvals)
}

func allowHost(stdout, stderr *os.File, approvals agent.Approvals, host, root string) int {
	if !isTerminal(os.Stdin) || !isTerminal(stdout) {
		return misuse(stderr, errAllowNeedsTerminal.Error())
	}
	if !confirmed(stdout, fmt.Sprintf("Let agents of %s call %s?", root, host)) {
		fmt.Fprintln(stdout, "Not allowed.")
		return exitFailed
	}
	if err := approvals.Allow(host); err != nil {
		return complain(stderr, err)
	}
	fmt.Fprintf(stdout, "Allowed %s. A running gostman mcp picks it up on its next call.\n", host)
	return exitPassed
}
