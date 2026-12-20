package jsonvalue

import (
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"strings"
)

var ErrNotPointer = errors.New("only JSON pointers are supported")

func Unescape(token string) string {
	if decoded, err := url.PathUnescape(token); err == nil {
		token = decoded
	}
	return strings.ReplaceAll(strings.ReplaceAll(token, "~1", "/"), "~0", "~")
}

func Walk(root any, pointer string) (any, error) {
	if pointer == "" || pointer == "/" {
		return root, nil
	}
	if !strings.HasPrefix(pointer, "/") {
		return nil, ErrNotPointer
	}
	current := root
	for _, raw := range strings.Split(pointer[1:], "/") {
		next, err := step(current, Unescape(raw))
		if err != nil {
			return nil, err
		}
		current = next
	}
	return current, nil
}

func step(current any, token string) (any, error) {
	switch typed := current.(type) {
	case map[string]any:
		next, ok := typed[token]
		if !ok {
			return nil, fmt.Errorf("%q does not exist", token)
		}
		return next, nil
	case []any:
		index, err := strconv.Atoi(token)
		if err != nil || index < 0 || index >= len(typed) {
			return nil, fmt.Errorf("%q is not an index in the list", token)
		}
		return typed[index], nil
	}
	return nil, fmt.Errorf("%q cannot be followed", token)
}
