package ai

import (
	"context"
	"net/http"
)

const (
	wireAnthropic = "anthropic"
	wireGemini    = "gemini"
	wireChat      = "chat"
)

type Config struct {
	Provider      string `json:"provider"`
	BaseURL       string `json:"baseUrl"`
	Model         string `json:"model"`
	AllowInsecure bool   `json:"allowInsecure"`
}

type Prompt struct {
	System string `json:"system"`
	User   string `json:"user"`
	Schema any    `json:"schema,omitempty"`
}

type Call struct {
	BaseURL   string
	Model     string
	Key       string
	Prompt    Prompt
	MaxTokens int
}

type Answer struct {
	Text   string
	CutOff bool
}

type Provider interface {
	Complete(ctx context.Context, call Call) (Answer, error)
	Models(ctx context.Context, call Call) ([]string, error)
}

type Preset struct {
	BaseURL     string
	KeyRequired bool
	Provider    func(client *http.Client) Provider
}

var presets = loadPresets()

func wireOf(rule providerRule) func(*http.Client) Provider {
	switch rule.Wire {
	case wireAnthropic:
		return func(client *http.Client) Provider { return anthropicWire{client} }
	case wireGemini:
		return func(client *http.Client) Provider { return geminiWire{client} }
	}
	return func(client *http.Client) Provider { return openAIWire{client: client, tokenField: rule.TokenField} }
}

func loadPresets() map[string]Preset {
	loaded := make(map[string]Preset, len(rules.Providers))
	for _, rule := range rules.Providers {
		loaded[rule.ID] = Preset{BaseURL: rule.BaseURL, KeyRequired: rule.KeyRequired, Provider: wireOf(rule)}
	}
	return loaded
}
