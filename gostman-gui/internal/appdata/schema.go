package appdata

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/responses"
	"github.com/kunalgoesbyken/gostman/workspace"
)

type SavedData struct {
	Variables           string                  `json:"variables,omitempty"`
	Environments        []workspace.Environment `json:"environments"`
	ActiveEnvironmentId string                  `json:"activeEnvironmentId"`
	Requests            []workspace.Request     `json:"requests"`
	Folders             []Folder                `json:"folders"`
	History             []HistoryEntry          `json:"history"`
	Cookies             []engine.CookieInfo     `json:"cookies"`
	Settings            Settings                `json:"settings"`
	Restricted          bool                    `json:"restricted,omitempty"`

	Globals                 []workspace.Environment `json:"globals,omitempty"`
	ActiveGlobalId          string                  `json:"activeGlobalId,omitempty"`
	CollectionVariables     string                  `json:"collectionVariables,omitempty"`
	CollectionVariablesMeta string                  `json:"collectionVariablesMeta,omitempty"`
	DotEnv                  map[string]string       `json:"dotEnv,omitempty"`
	CollectionSettings      workspace.Settings      `json:"collectionSettings"`
	SharedOrder             bool                    `json:"sharedOrder,omitempty"`
	Flows                   []workspace.Flow        `json:"flows,omitempty"`
	Specs                   []workspace.Spec        `json:"specs,omitempty"`

	SecretGaps map[string]map[string][]string `json:"secretGaps,omitempty"`
}

type Folder struct {
	workspace.Folder
	IsOpen bool `json:"isOpen"`
}

type HistoryEntry struct {
	workspace.Request
	StatusCode int           `json:"statusCode,omitempty"`
	NoResponse bool          `json:"noResponse,omitempty"`
	Calls      []HistoryCall `json:"calls,omitempty"`
	RequestID  string        `json:"requestId,omitempty"`
}

type HistoryCall struct {
	At         string            `json:"at"`
	StatusCode int               `json:"statusCode,omitempty"`
	NoResponse bool              `json:"noResponse,omitempty"`
	Reason     string            `json:"reason,omitempty"`
	DurationMs *int64            `json:"durationMs,omitempty"`
	Size       *int64            `json:"size,omitempty"`
	ResponseID string            `json:"responseId,omitempty"`
	Source     *responses.Source `json:"source,omitempty"`
	Host       string            `json:"host,omitempty"`
	Query      string            `json:"query,omitempty"`
}
