package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"reflect"
	"strings"

	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	jsonTag     = "json"
	defaultTag  = "default"
	unsetValue  = "unset"
	skippedName = "-"
	indent      = "  "
	outputFile  = "request_defaults.json"
)

type member struct {
	name  string
	value any
}

type object []member

func (o object) MarshalJSON() ([]byte, error) {
	var out bytes.Buffer
	out.WriteByte('{')
	for index, field := range o {
		if index > 0 {
			out.WriteByte(',')
		}
		name, err := json.Marshal(field.name)
		if err != nil {
			return nil, err
		}
		value, err := json.Marshal(field.value)
		if err != nil {
			return nil, err
		}
		out.Write(name)
		out.WriteByte(':')
		out.Write(value)
	}
	out.WriteByte('}')
	return out.Bytes(), nil
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "workspace/codegen:", err)
		os.Exit(1)
	}
}

func run() error {
	tree, err := describe(reflect.ValueOf(workspace.DefaultRequest()))
	if err != nil {
		return err
	}
	data, err := json.MarshalIndent(tree, "", indent)
	if err != nil {
		return err
	}
	return os.WriteFile(outputFile, append(data, '\n'), 0o644)
}

func describe(value reflect.Value) (any, error) {
	switch value.Kind() {
	case reflect.Struct:
		return describeStruct(value)
	case reflect.Slice:
		return []any{}, nil
	case reflect.String, reflect.Bool, reflect.Int, reflect.Int64:
		return value.Interface(), nil
	}
	return nil, fmt.Errorf("no default rule for %s", value.Type())
}

func describeStruct(value reflect.Value) (any, error) {
	var fields object
	for index := range value.NumField() {
		field := value.Type().Field(index)
		name, _, _ := strings.Cut(field.Tag.Get(jsonTag), ",")
		if name == "" || name == skippedName || field.Tag.Get(defaultTag) == unsetValue {
			continue
		}
		described, err := describe(value.Field(index))
		if err != nil {
			return nil, fmt.Errorf("%s: %w", field.Name, err)
		}
		fields = append(fields, member{name, described})
	}
	return fields, nil
}
