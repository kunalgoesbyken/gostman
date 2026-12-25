package ai

import (
	_ "embed"
	"time"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

//go:embed providers.json
var rulesJSON []byte

type limitRules struct {
	MaxPromptBytes        int `json:"maxPromptBytes"`
	MaxOutputBytes        int `json:"maxOutputBytes"`
	DefaultTokens         int `json:"defaultTokens"`
	MaxTokens             int `json:"maxTokens"`
	CheckTokens           int `json:"checkTokens"`
	MaxModels             int `json:"maxModels"`
	RequestTimeoutSeconds int `json:"requestTimeoutSeconds"`
	DetailBytes           int `json:"detailBytes"`
	MaxRetrySeconds       int `json:"maxRetrySeconds"`
}

type providerRule struct {
	ID          string `json:"id"`
	Wire        string `json:"wire"`
	TokenField  string `json:"tokenField"`
	BaseURL     string `json:"baseUrl"`
	KeyRequired bool   `json:"keyRequired"`
}

type rulesFile struct {
	Limits           limitRules `json:"limits"`
	Check            Prompt     `json:"check"`
	AnthropicVersion string     `json:"anthropicVersion"`
	CutOff           struct {
		Anthropic []string `json:"anthropic"`
		Chat      string   `json:"chat"`
		Gemini    string   `json:"gemini"`
	} `json:"cutOff"`
	Providers []providerRule `json:"providers"`
}

var rules = jsonvalue.Embedded[rulesFile](rulesJSON)

func requestTimeout() time.Duration {
	return time.Duration(rules.Limits.RequestTimeoutSeconds) * time.Second
}
