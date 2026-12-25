package engine

import (
	"encoding/json"
	"fmt"
	"net/url"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/redact"
	"golang.org/x/net/http/httpguts"
)

const (
	ParamAuthorize   = "authorize"
	ParamToken       = "token"
	ParamTokenHeader = "tokenHeader"
	ParamRefresh     = "refresh"

	paramKeyField     = "key"
	paramValueField   = "value"
	paramEnabledField = "enabled"
	paramInField      = "in"
	paramResource     = "resource"
	headerAccept      = "Accept"
)

type requestKind int

const (
	kindToken requestKind = iota
	kindRefresh
	kindDevice
)

var paramPlacements = []string{ParamAuthorize, ParamToken, ParamTokenHeader, ParamRefresh}

var repeatableParams = []string{paramResource}

type extraParam struct {
	key   string
	value string
	in    string
}

func readParams(raw string) ([]extraParam, error) {
	if strings.TrimSpace(raw) == "" {
		return nil, nil
	}
	decoded, err := decodeJSON(raw)
	if err != nil {
		return nil, fmt.Errorf("the extra OAuth 2 parameters are not a valid list: %w", err)
	}
	items, isList := decoded.([]any)
	if !isList {
		if object, isObject := decoded.(map[string]any); isObject && len(object) == 0 {
			return nil, nil
		}
		return nil, fmt.Errorf("the extra OAuth 2 parameters must be a list of rows")
	}
	var params []extraParam
	for _, item := range items {
		fields, isRow := item.(map[string]any)
		if !isRow || fields[paramEnabledField] == false || strings.TrimSpace(scalarString(fields[paramKeyField])) == "" {
			continue
		}
		param := extraParam{key: scalarString(fields[paramKeyField]), value: scalarString(fields[paramValueField]), in: scalarString(fields[paramInField])}
		if param.in == "" {
			param.in = ParamToken
		}
		if !slices.Contains(paramPlacements, param.in) {
			return nil, fmt.Errorf("the extra OAuth 2 parameter %q is sent in %q: choose %s", param.key, param.in, strings.Join(paramPlacements, ", "))
		}
		params = append(params, param)
	}
	return params, nil
}

func repeatedParam(name string) error {
	return fmt.Errorf("the extra OAuth 2 parameter %q repeats one that is already sent in the same request, and RFC 6749 allows each parameter once: remove it or clear the matching field", name)
}

func addAuthorizeParams(query url.Values, config OAuth2, substitute func(string) string) error {
	params, err := readParams(config.Params)
	if err != nil {
		return err
	}
	for _, param := range params {
		if param.in != ParamAuthorize {
			continue
		}
		name := strings.TrimSpace(substitute(param.key))
		if name == "" {
			continue
		}
		if _, taken := query[name]; taken && !slices.Contains(repeatableParams, name) {
			return repeatedParam(name)
		}
		query.Add(name, substitute(param.value))
	}
	return nil
}

func bodyPlacement(kind requestKind) string {
	if kind == kindRefresh {
		return ParamRefresh
	}
	return ParamToken
}

func clientAuthHeaders(isBasic bool) []string {
	owned := []string{headerAccept, HeaderContentType}
	if isBasic {
		owned = append(owned, headerAuthorization)
	}
	return owned
}

func withExtraParams(exchange TokenExchange, kind requestKind, body, headers []row, isBasic bool) ([]row, []row, error) {
	params, err := readParams(exchange.Config.Params)
	if err != nil || len(params) == 0 {
		return body, headers, err
	}
	expansion, err := newSubstitution(exchange.Variables)
	if err != nil {
		return nil, nil, err
	}
	sent := map[string]bool{}
	for _, entry := range body {
		sent[entry.Key] = true
	}
	owned := clientAuthHeaders(isBasic)
	for _, param := range params {
		name := strings.TrimSpace(expansion.apply(param.key))
		if name == "" {
			continue
		}
		switch param.in {
		case ParamTokenHeader:
			if err := checkHeader(name, expansion.apply(param.value), owned); err != nil {
				return nil, nil, err
			}
			headers = append(headers, field(param.key, param.value))
		case bodyPlacement(kind):
			if sent[name] && !slices.Contains(repeatableParams, name) {
				return nil, nil, repeatedParam(name)
			}
			sent[name] = true
			body = append(body, field(param.key, param.value))
		}
	}
	return body, headers, nil
}

func checkHeader(name, value string, owned []string) error {
	if !httpguts.ValidHeaderFieldName(name) {
		return fmt.Errorf("the extra OAuth 2 header name %q is not a valid header name", name)
	}
	if !httpguts.ValidHeaderFieldValue(value) {
		return fmt.Errorf("the value of the extra OAuth 2 header %q has a line break or control character", name)
	}
	if slices.ContainsFunc(owned, func(header string) bool { return strings.EqualFold(header, name) }) {
		return fmt.Errorf("the extra OAuth 2 header %q would replace a header Gostman sends itself for the token request: remove it", name)
	}
	return nil
}

func (c OAuth2) MapSecretParams(replace func(name, value string) string) OAuth2 {
	var rows []map[string]any
	if json.Unmarshal([]byte(c.Params), &rows) != nil {
		return c
	}
	changed := false
	for _, entry := range rows {
		name, _ := entry[paramKeyField].(string)
		value, isText := entry[paramValueField].(string)
		if !isText || !redact.IsSensitiveName(name) {
			continue
		}
		if replaced := replace(name, value); replaced != value {
			entry[paramValueField], changed = replaced, true
		}
	}
	if !changed {
		return c
	}
	if encoded, err := json.Marshal(rows); err == nil {
		c.Params = string(encoded)
	}
	return c
}
