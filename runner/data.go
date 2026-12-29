package runner

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"strings"
	"unicode"

	"github.com/kunalgoesbyken/gostman/datafile"
	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

const (
	iterationName      = "iteration"
	iterationCountName = "iterationCount"
)

func (o Options) DataValues() map[string]string {
	values := map[string]string{}
	for _, row := range o.Data {
		for name, raw := range row {
			values[name] = plainText(raw)
		}
	}
	return values
}

//go:embed limits.json
var limitsJSON []byte

var limits = jsonvalue.Embedded[struct {
	MaxIterations int `json:"maxIterations"`
	StreamSeconds int `json:"streamSeconds"`
	StreamEvents  int `json:"streamEvents"`
}](limitsJSON)

var MaxIterations = limits.MaxIterations

func (o Options) CheckIterations() error {
	if o.Retry < 0 || o.Retry > MaxRetries {
		return fmt.Errorf("--retry takes a number from 0 to %d", MaxRetries)
	}
	if err := o.checkRows(); err != nil {
		return err
	}
	if err := o.checkRowLabel(); err != nil {
		return err
	}
	if requested := max(o.Iterations, o.iterationCount()); requested > MaxIterations {
		return fmt.Errorf("a run is limited to %d iterations, this one asks for %d; lower the iteration count or use fewer data rows", MaxIterations, requested)
	}
	if o.UpdateSnapshots && o.iterationCount() > 1 {
		return errors.New("--update-snapshots needs a run that sends each request once; with several iterations or data rows every pass sees a different response and only one snapshot can be saved")
	}
	return nil
}

func (o Options) checkRows() error {
	if len(o.Rows) == 0 {
		return nil
	}
	if len(o.Data) == 0 {
		return errors.New("rows can only be chosen from a data file")
	}
	if o.Iterations > 0 {
		return errors.New("choose rows or an iteration count, not both")
	}
	for _, row := range o.Rows {
		if row < 1 || row > len(o.Data) {
			return fmt.Errorf("row %d is not in the data file, which has %d rows", row, len(o.Data))
		}
	}
	return nil
}

func (o Options) checkRowLabel() error {
	if o.RowLabel == "" {
		return nil
	}
	if len(o.Data) == 0 {
		return errors.New("iterations can only be labelled from a data file")
	}
	for _, row := range o.Data {
		if _, found := row[o.RowLabel]; found {
			return nil
		}
	}
	return fmt.Errorf("the data file has no column %q to label iterations with", o.RowLabel)
}

func (o Options) iterationCount() int {
	if len(o.Rows) > 0 {
		return len(o.Rows)
	}
	count := len(o.Data)
	if count == 0 {
		count = 1
	}
	if o.Iterations > 0 && (len(o.Data) == 0 || o.Iterations < len(o.Data)) {
		count = o.Iterations
	}
	return count
}

func (o Options) rowIndex(iteration int) int {
	if len(o.Rows) > 0 {
		return o.Rows[iteration] - 1
	}
	return iteration
}

func (o Options) iterationNumber(iteration int) int {
	if !o.isIterating() {
		return 0
	}
	return o.rowIndex(iteration) + 1
}

func (o Options) labelFor(iteration int) string {
	row := o.rowIndex(iteration)
	if o.RowLabel == "" || row >= len(o.Data) {
		return ""
	}
	raw, found := o.Data[row][o.RowLabel]
	if !found || string(raw) == "null" {
		return ""
	}
	return strings.Join(strings.FieldsFunc(plainText(raw), isLabelBreak), " ")
}

func isLabelBreak(character rune) bool {
	return unicode.IsSpace(character) || unicode.IsControl(character)
}

func (o Options) scriptIterationCount() int {
	if len(o.Rows) > 0 {
		return len(o.Data)
	}
	return o.iterationCount()
}

func (o Options) isIterating() bool {
	return len(o.Data) > 0 || o.Iterations > 1
}

func (o Options) givenFor(iteration int) datafile.Row {
	if !o.isIterating() {
		return nil
	}
	given := datafile.Row{}
	if row := o.rowIndex(iteration); row < len(o.Data) {
		maps.Copy(given, o.Data[row])
	}
	given[iterationName] = json.RawMessage(fmt.Sprint(o.iterationNumber(iteration)))
	given[iterationCountName] = json.RawMessage(fmt.Sprint(o.scriptIterationCount()))
	return given
}

func (v variables) withdraw(row datafile.Row, before variables) {
	for name, value := range row {
		if current, found := v[name]; !found || !bytes.Equal(current, value) {
			continue
		}
		if earlier, found := before[name]; found {
			v[name] = earlier
		} else {
			delete(v, name)
		}
	}
}
