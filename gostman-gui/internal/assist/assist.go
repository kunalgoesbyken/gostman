package assist

import (
	"context"
	"errors"
	"strings"

	"github.com/kunalgoesbyken/gostman/ai"
	"gostman-gui/internal/core"
	"gostman-gui/internal/secretstore"
)

const (
	aiKeyPrefix        = "ai:"
	aiKeyBindingSuffix = ":base"
	aiKeyMoved         = "This key was saved for a different address. Save it again for this base URL."
)

type AiReply struct {
	Text  string    `json:"text"`
	Error *ai.Error `json:"error"`
}

type AiModelsReply struct {
	Models []string  `json:"models"`
	Error  *ai.Error `json:"error"`
}

func aiKeyName(provider string) string { return aiKeyPrefix + provider }

func aiKeyBindingName(provider string) string { return aiKeyName(provider) + aiKeyBindingSuffix }

func (s *Assist) boundAiKey(config ai.Config) (string, *ai.Error) {
	base, problem := ai.ResolveBase(config)
	if problem != nil {
		return "", problem
	}
	key, stored := s.vault.Get(aiKeyName(config.Provider))
	if !stored {
		return "", nil
	}
	if bound, _ := s.vault.Get(aiKeyBindingName(config.Provider)); bound != base {
		return "", &ai.Error{Kind: ai.KindConfig, Message: aiKeyMoved}
	}
	return key, nil
}

func (s *Assist) AiKeyStored(provider string) bool {
	_, stored := s.vault.Get(aiKeyName(provider))
	return stored
}

func (s *Assist) AiSaveKey(config ai.Config, key string) error {
	trimmed := strings.TrimSpace(key)
	if trimmed == "" {
		return errors.New("paste a key first")
	}
	base, problem := ai.ResolveBase(config)
	if problem != nil {
		return errors.New(problem.Message)
	}
	if err := s.vault.Set(aiKeyName(config.Provider), trimmed); err != nil {
		return err
	}
	return s.vault.Set(aiKeyBindingName(config.Provider), base)
}

func (s *Assist) AiRemoveKey(provider string) error {
	if err := s.vault.Remove(aiKeyBindingName(provider)); err != nil {
		return err
	}
	return s.vault.Remove(aiKeyName(provider))
}

func (s *Assist) AiPreview(provider string, prompt ai.Prompt, secrets []string) ai.Prompt {
	key, _ := s.vault.Get(aiKeyName(provider))
	return ai.Scrub(prompt, append(secrets, key))
}

func aiFailure(err error) *ai.Error {
	if err == nil {
		return nil
	}
	var failed *ai.Error
	if errors.As(err, &failed) {
		return failed
	}
	return &ai.Error{Kind: ai.KindNetwork, Message: err.Error()}
}

func (s *Assist) withAiKey(id string, config ai.Config, call func(ctx context.Context, key string) error) *ai.Error {
	ctx, release := s.core.Tracked(id, 0)
	defer release()
	key, problem := s.boundAiKey(config)
	if problem != nil {
		return problem
	}
	return aiFailure(call(ctx, key))
}

func (s *Assist) AiComplete(id string, config ai.Config, prompt ai.Prompt, secrets []string, maxTokens int) AiReply {
	var text string
	problem := s.withAiKey(id, config, func(ctx context.Context, key string) (err error) {
		text, err = ai.Run(ctx, config, key, prompt, secrets, maxTokens)
		return err
	})
	return AiReply{Text: text, Error: problem}
}

func (s *Assist) AiCheck(id string, config ai.Config) AiReply {
	return AiReply{Error: s.withAiKey(id, config, func(ctx context.Context, key string) error {
		return ai.Check(ctx, config, key)
	})}
}

func (s *Assist) AiModels(id string, config ai.Config) AiModelsReply {
	var models []string
	problem := s.withAiKey(id, config, func(ctx context.Context, key string) (err error) {
		models, err = ai.Models(ctx, config, key)
		return err
	})
	return AiModelsReply{Models: models, Error: problem}
}

func (s *Assist) AiCancel(id string) {
	s.core.Cancel(id)
}

type Assist struct {
	core  *core.Core
	vault *secretstore.Store
}

func New(app *core.Core, vault *secretstore.Store) *Assist {
	return &Assist{core: app, vault: vault}
}
