package runner

import (
	"fmt"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
)

const badStatusFrom = 400

type requestKey struct {
	id     string
	folder string
	name   string
}

func keyOf(result Result) requestKey {
	return requestKey{result.ID, result.Folder, result.Name}
}

func (r *Report) locate(files map[string]string) {
	for index := range r.Results {
		r.Results[index].File = files[r.Results[index].ID]
	}
}

func (r Result) Where() string {
	name := strings.Join(strings.Fields(r.ReportName()), " ")
	if r.File == "" {
		return name
	}
	return fmt.Sprintf("%s (%s)", name, r.File)
}

func (r Result) isUnchecked() bool {
	return !r.IsSkipped() && r.Handled == "" && !r.Failed && len(r.Tests) == 0
}

func (r Result) hasBadStatus() bool {
	return r.StatusCode >= badStatusFrom
}

func (s *Summary) audit(result Result, seen map[requestKey]bool) {
	if result.IsSkipped() || result.Handled != "" {
		return
	}
	if !result.Failed && result.Tries > 1 {
		s.Retried++
	}
	key := keyOf(result)
	if seen[key] {
		return
	}
	seen[key] = true
	if len(result.Unresolved) > 0 {
		s.Undefined++
	}
	if result.isUnchecked() {
		s.NoChecks++
		if result.hasBadStatus() {
			s.BadStatus++
		}
	}
}

func (r Report) Gaps() []string {
	var gaps []string
	if r.Summary.Requests == 0 {
		gaps = append(gaps, "no request ran")
	}
	seen := map[requestKey]bool{}
	for _, result := range r.Results {
		if result.IsSkipped() || result.Handled != "" || seen[keyOf(result)] {
			continue
		}
		if len(result.Unresolved) > 0 {
			seen[keyOf(result)] = true
			gaps = append(gaps, fmt.Sprintf("%s: %s", result.Where(), engine.NotDefined(result.Unresolved)))
			continue
		}
		if result.isUnchecked() && result.hasBadStatus() {
			seen[keyOf(result)] = true
			gaps = append(gaps, fmt.Sprintf("%s: got %s and has no checks", result.Where(), result.Status))
		}
	}
	return gaps
}
