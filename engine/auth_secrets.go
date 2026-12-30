package engine

import (
	_ "embed"
	"encoding/json"
	"reflect"
	"strings"
)

//go:embed auth_secrets.json
var authSecretsJSON []byte

const oauth2Prefix = "oauth2."

type AuthSecret struct {
	Value       *string
	Placeholder string
	Agent       string
	Scan        string
	Guard       string
}

type authSecretField struct {
	Path        string `json:"path"`
	Placeholder string `json:"placeholder"`
	Agent       string `json:"agent"`
	Scan        string `json:"scan"`
	Guard       string `json:"guard"`
}

type authSecretSlot struct {
	index  []int
	secret AuthSecret
}

var (
	authSlots   = loadAuthSlots(reflect.TypeFor[Auth](), "")
	oauth2Slots = loadAuthSlots(reflect.TypeFor[OAuth2](), oauth2Prefix)
)

func loadAuthSlots(root reflect.Type, prefix string) []authSecretSlot {
	var fields []authSecretField
	if err := json.Unmarshal(authSecretsJSON, &fields); err != nil {
		panic("engine: auth_secrets.json is invalid: " + err.Error())
	}
	var slots []authSecretSlot
	for _, field := range fields {
		path, found := strings.CutPrefix(field.Path, prefix)
		if !found {
			continue
		}
		index, ok := indexByJSONPath(root, strings.Split(path, "."))
		if !ok {
			panic("engine: auth_secrets.json names a field that does not exist: " + field.Path)
		}
		slots = append(slots, authSecretSlot{index: index, secret: AuthSecret{Placeholder: field.Placeholder, Agent: field.Agent, Scan: field.Scan, Guard: field.Guard}})
	}
	return slots
}

func fieldByJSONName(owner reflect.Type, name string) (int, bool) {
	for candidate := range owner.NumField() {
		if tag, _, _ := strings.Cut(owner.Field(candidate).Tag.Get("json"), ","); tag == name {
			return candidate, true
		}
	}
	return 0, false
}

func indexByJSONPath(root reflect.Type, names []string) ([]int, bool) {
	var index []int
	current := root
	for _, name := range names {
		if current.Kind() != reflect.Struct {
			return nil, false
		}
		candidate, found := fieldByJSONName(current, name)
		if !found {
			return nil, false
		}
		index = append(index, candidate)
		current = current.Field(candidate).Type
	}
	return index, current.Kind() == reflect.String
}

func boundSecrets(slots []authSecretSlot, root reflect.Value) []AuthSecret {
	secrets := make([]AuthSecret, len(slots))
	for position, slot := range slots {
		secrets[position] = slot.secret
		secrets[position].Value = root.FieldByIndex(slot.index).Addr().Interface().(*string)
	}
	return secrets
}

func (a *Auth) Secrets() []AuthSecret {
	return boundSecrets(authSlots, reflect.ValueOf(a).Elem())
}

func (c *OAuth2) Secrets() []AuthSecret {
	return boundSecrets(oauth2Slots, reflect.ValueOf(c).Elem())
}
