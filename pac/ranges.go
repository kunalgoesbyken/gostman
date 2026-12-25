package pac

import (
	"strings"
	"time"

	"github.com/dop251/goja"
)

const gmtKeyword = "GMT"

var (
	weekdayNames = abbreviations(int(time.Sunday), int(time.Saturday), func(index int) string { return time.Weekday(index).String() })
	monthNames   = abbreviations(int(time.January), int(time.December), func(index int) string { return time.Month(index).String() })
)

func abbreviations(first, last int, name func(int) string) map[string]int {
	found := make(map[string]int, last-first+1)
	for index := first; index <= last; index++ {
		found[strings.ToUpper(name(index)[:abbreviationLength])] = index
	}
	return found
}

const (
	kindDay            = 'd'
	kindMonth          = 'm'
	kindYear           = 'y'
	firstYear          = 1000
	abbreviationLength = 3
	secondsInHour      = int(time.Hour / time.Second)
	secondsInMin       = int(time.Minute / time.Second)
	lastMinuteSecs     = secondsInMin - 1
)

type rangeArgument struct {
	number int
	name   string
}

func (a rangeArgument) isName() bool {
	return a.name != ""
}

func rangeArguments(call goja.FunctionCall) ([]rangeArgument, time.Time) {
	now := time.Now()
	values := call.Arguments
	if count := len(values); count > 0 && strings.EqualFold(values[count-1].String(), gmtKeyword) {
		now, values = now.UTC(), values[:count-1]
	}
	arguments := make([]rangeArgument, len(values))
	for index, value := range values {
		if text, isText := value.Export().(string); isText {
			arguments[index] = rangeArgument{name: strings.ToUpper(strings.TrimSpace(text))}
			continue
		}
		arguments[index] = rangeArgument{number: int(value.ToInteger())}
	}
	return arguments, now
}

func withinRange(current, from, to int, wraps bool) bool {
	if from <= to {
		return current >= from && current <= to
	}
	return wraps && (current >= from || current <= to)
}

func weekdayRange(call goja.FunctionCall, vm *goja.Runtime) goja.Value {
	arguments, now := rangeArguments(call)
	if len(arguments) == 0 || len(arguments) > 2 {
		return vm.ToValue(false)
	}
	days := make([]int, len(arguments))
	for index, argument := range arguments {
		day, known := weekdayNames[argument.name]
		if !known {
			return vm.ToValue(false)
		}
		days[index] = day
	}
	return vm.ToValue(withinRange(int(now.Weekday()), days[0], days[len(days)-1], true))
}

func timeRange(call goja.FunctionCall, vm *goja.Runtime) goja.Value {
	arguments, now := rangeArguments(call)
	from, to, valid := clockSpan(arguments)
	current := now.Hour()*secondsInHour + now.Minute()*secondsInMin + now.Second()
	return vm.ToValue(valid && withinRange(current, from, to, true))
}

func clockSpan(arguments []rangeArgument) (from, to int, valid bool) {
	numbers := make([]int, len(arguments))
	for index, argument := range arguments {
		if argument.isName() {
			return 0, 0, false
		}
		numbers[index] = argument.number
	}
	switch len(numbers) {
	case 1:
		return numbers[0] * secondsInHour, numbers[0]*secondsInHour + secondsInHour - 1, true
	case 2:
		return numbers[0] * secondsInHour, numbers[1]*secondsInHour + secondsInHour - 1, true
	case 4:
		return numbers[0]*secondsInHour + numbers[1]*secondsInMin, numbers[2]*secondsInHour + numbers[3]*secondsInMin + lastMinuteSecs, true
	case 6:
		return numbers[0]*secondsInHour + numbers[1]*secondsInMin + numbers[2], numbers[3]*secondsInHour + numbers[4]*secondsInMin + numbers[5], true
	}
	return 0, 0, false
}

func dateRange(call goja.FunctionCall, vm *goja.Runtime) goja.Value {
	arguments, now := rangeArguments(call)
	current, from, to, wraps, valid := dateSpan(arguments, now)
	return vm.ToValue(valid && withinRange(current, from, to, wraps))
}

func dateSpan(arguments []rangeArgument, now time.Time) (current, from, to int, wraps, valid bool) {
	day, month, year := now.Day(), int(now.Month()), now.Year()
	var shape strings.Builder
	values := make([]int, len(arguments))
	for index, argument := range arguments {
		kind, value := dateKind(argument)
		shape.WriteRune(kind)
		values[index] = value
	}
	last := len(values) - 1
	switch shape.String() {
	case "d", "dd":
		return day, values[0], values[last], true, true
	case "m", "mm":
		return month, values[0], values[last], true, true
	case "y", "yy":
		return year, values[0], values[last], false, true
	case "dmdm":
		return month*100 + day, values[1]*100 + values[0], values[3]*100 + values[2], true, true
	case "mymy":
		return year*100 + month, values[1]*100 + values[0], values[3]*100 + values[2], false, true
	case "dmydmy":
		return year*10000 + month*100 + day, values[2]*10000 + values[1]*100 + values[0], values[5]*10000 + values[4]*100 + values[3], false, true
	}
	return 0, 0, 0, false, false
}

func dateKind(argument rangeArgument) (rune, int) {
	if argument.isName() {
		if month, known := monthNames[argument.name]; known {
			return kindMonth, month
		}
		return 0, 0
	}
	if argument.number >= firstYear {
		return kindYear, argument.number
	}
	return kindDay, argument.number
}
