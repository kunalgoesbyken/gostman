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
	return startsMarker(line, conflictOurs) || startsMarker(line, conflictBase) || line == conflictSplit || startsMarker(line, conflictTheirs)
}

func startsMarker(line, marker string) bool {
	rest, found := strings.CutPrefix(line, marker)
	return found && (rest == "" || rest[0] == ' ')
}

func HasConflictMarkers(content string) bool {
	_, found := conflictLines([]byte(content))
	return found
}

func conflictLines(content []byte) (first int, found bool) {
	var opened bool
	for index, line := range strings.Split(string(content), "\n") {
		line = strings.TrimRight(line, "\r")
		switch {
		case startsMarker(line, conflictOurs):
			first, opened = index+1, true
		case opened && startsMarker(line, conflictTheirs):
			return first, true
		}
	}
	return 0, false
}
