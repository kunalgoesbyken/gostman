package workspace

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"sort"
	"strings"
)

const (
	AgentDirectory      = ".gostman"
	RunsFolder          = "runs"
	agentLedger         = AgentDirectory + "/agent-requests.json"
	agentVariableLedger = AgentDirectory + "/agent-variables.json"
)

type AgentValues map[string]map[string]string

func Fingerprint(value string) string {
	sum := sha256.Sum256([]byte(value))
	return hex.EncodeToString(sum[:])
}

func (w *Workspace) readLedger(path string, target any) error {
	content, err := w.disk.read(path)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	if err := json.Unmarshal(content, target); err != nil {
		return fmt.Errorf("%s cannot be read: %w", path, err)
	}
	return nil
}

func (w *Workspace) writeLedger(path string, value any) error {
	content, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return err
	}
	if err := w.disk.makeDirectory(AgentDirectory); err != nil {
		return err
	}
	return w.disk.write(path, append(content, '\n'))
}

func idsFromLines(content []byte) ([]string, bool) {
	var ids []string
	var opened, closed bool
	for _, line := range strings.Split(string(content), "\n") {
		line = strings.TrimSuffix(strings.TrimSpace(line), ",")
		opened = opened || line == "["
		closed = line == "]" || closed && (line == "" || isConflictMarker(line))
		if line == "" || line == "[" || line == "]" || isConflictMarker(line) {
			continue
		}
		var id string
		if json.Unmarshal([]byte(line), &id) != nil {
			return nil, false
		}
		ids = append(ids, id)
	}
	return ids, opened && closed && len(ids) > 0
}

func (w *Workspace) readAgentLedger() (map[string]bool, error) {
	var ids []string
	err := w.readLedger(agentLedger, &ids)
	if err != nil {
		content, readErr := w.disk.read(agentLedger)
		lines, usable := idsFromLines(content)
		if readErr != nil || !usable {
			return nil, err
		}
		ids = lines
	}
	authored := map[string]bool{}
	for _, id := range ids {
		authored[id] = true
	}
	return authored, nil
}

func (w *Workspace) AgentAuthored() (map[string]bool, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.readAgentLedger()
}

func (w *Workspace) MarkAgentAuthored(ids ...string) error {
	w.mu.Lock()
	defer w.mu.Unlock()
	unlock, err := w.lockLedgers()
	if err != nil {
		return err
	}
	defer unlock()
	authored, err := w.readAgentLedger()
	if err != nil {
		return err
	}
	grown := false
	for _, id := range ids {
		grown = grown || !authored[id]
		authored[id] = true
	}
	if !grown {
		return nil
	}
	listed := make([]string, 0, len(authored))
	for id := range authored {
		listed = append(listed, id)
	}
	sort.Strings(listed)
	return w.writeLedger(agentLedger, listed)
}

func (w *Workspace) readVariableLedger() (AgentValues, error) {
	written := AgentValues{}
	if err := w.readLedger(agentVariableLedger, &written); err != nil {
		return nil, err
	}
	return written, nil
}

func (w *Workspace) AgentVariables() (AgentValues, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.readVariableLedger()
}

func (w *Workspace) MarkAgentVariables(environmentID string, values map[string]string) error {
	if len(values) == 0 {
		return nil
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	unlock, err := w.lockLedgers()
	if err != nil {
		return err
	}
	defer unlock()
	written, err := w.readVariableLedger()
	if err != nil {
		return err
	}
	if written[environmentID] == nil {
		written[environmentID] = map[string]string{}
	}
	for name, value := range values {
		written[environmentID][name] = Fingerprint(value)
	}
	return w.writeLedger(agentVariableLedger, written)
}
