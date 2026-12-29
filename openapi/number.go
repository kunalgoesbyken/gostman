package openapi

import (
	"encoding/json"
	"math"
	"math/big"
	"strconv"
)

func NumberText(value any) (string, bool) {
	switch typed := value.(type) {
	case int64:
		return strconv.FormatInt(typed, 10), true
	case float64:
		return strconv.FormatFloat(typed, 'f', -1, 64), true
	}
	return "", false
}

func Number(value any) (*big.Rat, bool) {
	switch typed := value.(type) {
	case int64:
		return new(big.Rat).SetInt64(typed), true
	case float64:
		exact := new(big.Rat).SetFloat64(typed)
		return exact, exact != nil
	}
	return nil, false
}

func numberValue(value any) any {
	switch typed := value.(type) {
	case json.Number:
		if whole, err := typed.Int64(); err == nil {
			return whole
		}
		if fraction, err := typed.Float64(); err == nil {
			return fraction
		}
		return typed.String()
	case int:
		return int64(typed)
	case uint64:
		if typed <= math.MaxInt64 {
			return int64(typed)
		}
		return float64(typed)
	}
	return value
}

type Bound struct {
	Value     any
	Exclusive bool
}

func (b Bound) Tighter(than Bound, lower bool) bool {
	first, _ := Number(b.Value)
	second, _ := Number(than.Value)
	order := first.Cmp(second)
	if !lower {
		order = -order
	}
	return order > 0 || order == 0 && b.Exclusive && !than.Exclusive
}

func LowerBound(schema map[string]any) (Bound, bool) {
	return boundOf(schema, "minimum", "exclusiveMinimum", true)
}

func UpperBound(schema map[string]any) (Bound, bool) {
	return boundOf(schema, "maximum", "exclusiveMaximum", false)
}

func boundOf(schema map[string]any, inclusive, exclusive string, lower bool) (Bound, bool) {
	var found Bound
	have := false
	take := func(candidate Bound) {
		if _, ok := Number(candidate.Value); ok && (!have || candidate.Tighter(found, lower)) {
			found, have = candidate, true
		}
	}
	if turnedOn, isFlag := schema[exclusive].(bool); isFlag {
		take(Bound{Value: schema[inclusive], Exclusive: turnedOn})
		return found, have
	}
	take(Bound{Value: schema[inclusive]})
	take(Bound{Value: schema[exclusive], Exclusive: true})
	return found, have
}
