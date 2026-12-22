package workspace

import "strings"

const (
	conflictOurs   = "<<<<<<<"
	conflictBase   = "|||||||"
	conflictSplit  = "======="
	conflictTheirs = ">>>>>>>"
)

const conflictMessage = "the file still holds Git merge conflict markers. Keep the version you want and delete the lines that start with <<<<<<<, ======= and >>>>>>>. If two people created a request with the same name, both versions are in this file: copy each side into its own file under different names (their ids differ, so both stay), then add the files to Git"

func isConflictMarker(line string) bool {
	return strings.HasPrefix(line, conflictOurs) || strings.HasPrefix(line, conflictBase) || line == conflictSplit || strings.HasPrefix(line, conflictTheirs)
}

func conflictLines(content []byte) (first int, found bool) {
	var opened bool
	for index, line := range strings.Split(string(content), "\n") {
		line = strings.TrimRight(line, "\r")
		switch {
		case strings.HasPrefix(line, conflictOurs):
			first, opened = index+1, true
		case opened && strings.HasPrefix(line, conflictTheirs):
			return first, true
		}
	}
	return 0, false
}
