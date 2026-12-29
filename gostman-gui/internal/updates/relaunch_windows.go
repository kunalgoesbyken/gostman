package updates

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/childproc"
)

const (
	relaunchPid       = "GOSTMAN_RELAUNCH_PID"
	relaunchTarget    = "GOSTMAN_RELAUNCH_TARGET"
	relaunchInstaller = "GOSTMAN_RELAUNCH_INSTALLER"
	relaunchDigest    = "GOSTMAN_RELAUNCH_SHA256"
	relaunchOptions   = "GOSTMAN_RELAUNCH_OPTIONS"
	installerOptions  = "/S /D=%s"
)

var relaunchScript = strings.Join([]string{
	"$ErrorActionPreference = 'SilentlyContinue'",
	fmt.Sprintf("Wait-Process -Id ([int]$env:%s) -Timeout 120", relaunchPid),
	fmt.Sprintf("if (Get-Process -Id ([int]$env:%s)) { exit }", relaunchPid),
	fmt.Sprintf("if ($env:%[1]s) { try { $file = [IO.File]::Open($env:%[1]s, 'Open', 'Read', 'Read'); $digest = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($file)).Replace('-', ''); if ($digest -eq $env:%[2]s) { Start-Process -FilePath $env:%[1]s -ArgumentList $env:%[3]s -Wait } } catch {} finally { if ($file) { $file.Dispose() } } }", relaunchInstaller, relaunchDigest, relaunchOptions),
	fmt.Sprintf("Start-Process -FilePath $env:%s", relaunchTarget),
}, "; ")

func powerShell() string {
	return filepath.Join(os.Getenv("SystemRoot"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
}

func relaunchEnvironment(plan installPlan, staged stagedUpdate) []string {
	environment := []string{
		relaunchPid + "=" + strconv.Itoa(os.Getpid()),
		relaunchTarget + "=" + plan.Target,
	}
	if plan.Method == methodInstaller && staged.Sha256 != "" {
		environment = append(environment,
			relaunchInstaller+"="+stagedPath(staged),
			relaunchDigest+"="+staged.Sha256,
			relaunchOptions+"="+fmt.Sprintf(installerOptions, filepath.Dir(plan.Target)),
		)
	}
	return environment
}

func relaunchAfterExit(plan installPlan, staged stagedUpdate) error {
	command := exec.Command(powerShell(), "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", relaunchScript)
	command.Env = append(os.Environ(), relaunchEnvironment(plan, staged)...)
	childproc.NoWindow(command)
	return command.Start()
}
