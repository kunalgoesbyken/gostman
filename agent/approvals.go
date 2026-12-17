package agent

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/responses"
)

const (
	approvalsFolder = "agent-hosts"
	approvedSuffix  = ".approved.json"
	refusedSuffix   = ".refused.json"
	identityLength  = 16
	largestList     = 128 << 10
	mostApproved    = 500
	mostRefused     = 100
	replaceTries    = 5
	replacePause    = 20 * time.Millisecond
)

var (
	caseBlindSystems = []string{"windows", "darwin"}
	writing          sync.Mutex
	errUnusableList  = errors.New("the list cannot be used")
	errTooManyHosts  = fmt.Errorf("at most %d hosts can be allowed; revoke some first", mostApproved)
	errNoDataFolder  = errors.New("the Gostman data folder is not known here (APPDATA or HOME is not set), or it lies inside the workspace, so host approvals are not available")
)

type Approvals struct {
	workspace string
	directory string
	identity  string
}

type hostList struct {
	Workspace string   `json:"workspace"`
	Hosts     []string `json:"hosts"`
}

func workspaceKey(root string) string {
	key, err := filepath.Abs(root)
	if err != nil {
		key = root
	}
	if resolved, err := filepath.EvalSymlinks(key); err == nil {
		key = resolved
	}
	if slices.Contains(caseBlindSystems, runtime.GOOS) {
		key = strings.ToLower(key)
	}
	return key
}

func insideFolder(folder, path string) bool {
	relative, err := filepath.Rel(folder, path)
	return err == nil && relative != ".." && !strings.HasPrefix(relative, ".."+string(filepath.Separator))
}

func OpenApprovals(dataFolder, root string) Approvals {
	key := workspaceKey(root)
	sum := sha256.Sum256([]byte(key))
	approvals := Approvals{workspace: key, identity: hex.EncodeToString(sum[:])[:identityLength]}
	if filepath.IsAbs(dataFolder) && !insideFolder(key, workspaceKey(dataFolder)) {
		approvals.directory = filepath.Join(dataFolder, approvalsFolder)
	}
	return approvals
}

func (a Approvals) path(suffix string) string {
	return filepath.Join(a.directory, a.identity+suffix)
}

func readFile(path string) ([]byte, error) {
	var failure error
	for attempt := 0; attempt < replaceTries; attempt++ {
		file, err := os.Open(path)
		if errors.Is(err, fs.ErrNotExist) {
			return nil, nil
		}
		if err == nil {
			defer file.Close()
			return io.ReadAll(io.LimitReader(file, largestList+1))
		}
		failure = err
		time.Sleep(replacePause)
	}
	return nil, failure
}

func (a Approvals) read(suffix string) ([]string, error) {
	if a.directory == "" {
		return nil, errNoDataFolder
	}
	content, err := readFile(a.path(suffix))
	if err != nil || content == nil {
		return nil, err
	}
	if len(content) > largestList {
		return nil, fmt.Errorf("%w: it is larger than %d bytes", errUnusableList, largestList)
	}
	var list hostList
	if err := json.Unmarshal(content, &list); err != nil {
		return nil, fmt.Errorf("%w: %v", errUnusableList, err)
	}
	return list.Hosts, nil
}

func exactHosts(listed []string, most int) []string {
	var hosts []string
	for _, entry := range listed {
		host, err := engine.ExactHost(entry)
		if err == nil && !slices.Contains(hosts, host) {
			hosts = append(hosts, host)
		}
		if len(hosts) == most {
			break
		}
	}
	return hosts
}

func (a Approvals) write(suffix string, hosts []string) error {
	if a.directory == "" {
		return errNoDataFolder
	}
	content, err := json.MarshalIndent(hostList{Workspace: a.workspace, Hosts: hosts}, "", "  ")
	if err != nil {
		return err
	}
	var failure error
	for attempt := 0; attempt < replaceTries; attempt++ {
		if failure = responses.WriteAtomically(a.directory, a.path(suffix), append(content, '\n')); failure == nil {
			return nil
		}
		time.Sleep(replacePause)
	}
	return failure
}

func (a Approvals) Allowed() ([]string, error) {
	listed, err := a.read(approvedSuffix)
	return exactHosts(listed, mostApproved), err
}

func (a Approvals) current() ([]string, error) {
	hosts, err := a.Allowed()
	if errors.Is(err, errUnusableList) {
		return nil, nil
	}
	return hosts, err
}

func (a Approvals) Allow(host string) error {
	exact, err := engine.ExactHost(host)
	if err != nil {
		return fmt.Errorf("%q: %w", host, err)
	}
	writing.Lock()
	defer writing.Unlock()
	hosts, err := a.current()
	if err != nil {
		return err
	}
	if slices.Contains(hosts, exact) {
		return nil
	}
	if len(hosts) >= mostApproved {
		return errTooManyHosts
	}
	return a.write(approvedSuffix, append(hosts, exact))
}

func (a Approvals) Revoke(host string) error {
	exact := engine.CanonicalHost(host)
	writing.Lock()
	defer writing.Unlock()
	hosts, err := a.current()
	if err != nil {
		return err
	}
	kept := slices.DeleteFunc(slices.Clone(hosts), func(listed string) bool { return listed == exact })
	if len(kept) == len(hosts) {
		return nil
	}
	return a.write(approvedSuffix, kept)
}

func (a Approvals) Refused() []string {
	listed, _ := a.read(refusedSuffix)
	return exactHosts(listed, mostRefused)
}
