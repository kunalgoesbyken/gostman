package secrets

import (
	"fmt"
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

func pickField(fields map[string]string, field, fallback, hint string) (string, error) {
	if field == "" {
		field = fallback
	}
	value, found := fields[field]
	if !found {
		return "", fmt.Errorf("there is no field %q; the fields are %s%s", field, strings.Join(jsonvalue.SortedKeys(fields), ", "), hint)
	}
	if value == "" {
		return "", fmt.Errorf("the field %q is empty", field)
	}
	return value, nil
}

func readsOneTimeCode(ref Ref) bool {
	return ref.Field == entryTOTP
}
