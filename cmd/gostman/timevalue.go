package main

import (
	"errors"
	"flag"
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
)

const noTimeoutWord = "none"

var timeUnitNames = map[time.Duration]string{time.Millisecond: "milliseconds", time.Second: "seconds"}

func timeProblem(unit time.Duration, extra string) error {
	return fmt.Errorf("give a number of %s or a duration such as 500ms, 10s or 2m%s", timeUnitNames[unit], extra)
}

func parseTime(text string, unit time.Duration) (time.Duration, error) {
	text = strings.TrimSpace(text)
	if count, err := strconv.ParseUint(text, 10, 63); err == nil {
		if count > uint64(math.MaxInt64/unit) {
			return 0, timeProblem(unit, "")
		}
		return time.Duration(count) * unit, nil
	}
	parsed, err := time.ParseDuration(text)
	if err != nil || parsed < 0 {
		return 0, timeProblem(unit, "")
	}
	return parsed, nil
}

type timeFlag struct {
	target *time.Duration
	unit   time.Duration
}

func timeValue(flags *flag.FlagSet, name string, target *time.Duration, unit time.Duration) {
	flags.Var(timeFlag{target: target, unit: unit}, name, "")
}

func (t timeFlag) String() string {
	if t.target == nil {
		return ""
	}
	return t.target.String()
}

func (t timeFlag) Set(value string) error {
	parsed, err := parseTime(value, t.unit)
	if err != nil {
		return err
	}
	*t.target = parsed
	return nil
}

type timeoutFlag int

func (t *timeoutFlag) String() string {
	if t != nil && *t == engine.NoTimeoutMs {
		return noTimeoutWord
	}
	return strconv.Itoa(int(*t))
}

func (t *timeoutFlag) Set(value string) error {
	text := strings.TrimSpace(value)
	if strings.EqualFold(text, noTimeoutWord) {
		*t = engine.NoTimeoutMs
		return nil
	}
	parsed, err := parseTime(text, time.Millisecond)
	if err != nil {
		return errors.New(err.Error() + ", or " + noTimeoutWord)
	}
	*t = timeoutFlag(wholeMilliseconds(parsed))
	return nil
}

func wholeMilliseconds(span time.Duration) int {
	return int((span + time.Millisecond - 1) / time.Millisecond)
}

func (t timeoutFlag) duration() time.Duration {
	return time.Duration(t) * time.Millisecond
}
