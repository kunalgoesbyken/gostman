package agent

import (
	"context"
	"fmt"
	"maps"
	"slices"
	"sort"
	"sync"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/redact"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/workspace"
)

type Client struct {
	session *runner.Session
	catalog *runner.Session
	guard   *redact.Redactor
	policy  engine.Policy
	secrets sync.Map
	labels  labelMemo
}

func NewClient(policy engine.Policy) (*Client, error) {
	return NewScopedClient(policy, redact.AllValues)
}

func NewScopedClient(policy engine.Policy, scope redact.Scope) (*Client, error) {
	session, err := runner.NewSession(policy)
	if err != nil {
		return nil, err
	}
	client := &Client{session: session, catalog: session, guard: redact.NewScoped(scope), policy: policy}
	session.Watch(client.witness)
	return client, nil
}

func (c *Client) Keep(keeper func(runner.Request, engine.Response)) {
	c.session.Keep(c.keeping(keeper, c.absorb))
}

func (c *Client) keeping(keeper func(runner.Request, engine.Response), learn func()) func(runner.Request, engine.Response) {
	if keeper == nil {
		return nil
	}
	return func(request runner.Request, response engine.Response) {
		learn()
		response.Headers = maskHeaders(response.Headers, always)
		cleanedRequest, err := redact.Clean(c.guard, request)
		if err != nil {
			return
		}
		body, holdsBody := response.Body, response.Error == ""
		if holdsBody {
			response.Body = ""
		}
		cleanedResponse, err := redact.Clean(c.guard, response)
		if err != nil {
			return
		}
		if holdsBody {
			cleanedResponse.Body = body
		}
		keeper(cleanedRequest, cleanedResponse)
	}
}

func (c *Client) separateCatalog() error {
	catalog, err := runner.NewSession(c.policy)
	c.catalog = catalog
	return err
}

func sorted(names []string) []string {
	sort.Strings(names)
	return names
}

func sortedKeys(values map[string]string) []string {
	return slices.Sorted(maps.Keys(values))
}

func (c *Client) Enter(stored runner.Collection, environment string, overrides map[string]string) error {
	return c.EnterFolder(stored, "", environment, overrides)
}

func (c *Client) EnterFolder(stored runner.Collection, folder, environment string, overrides map[string]string) error {
	c.markSecrets(stored)
	if err := c.session.Enter(stored, folder, environment, overrides); err != nil {
		return err
	}
	c.absorb()
	return c.Study(stored)
}

func (c *Client) AllowProtected(allowed bool) {
	c.session.AllowProtected(allowed)
}

func (c *Client) SetVariables(overrides map[string]string) {
	c.session.Set(overrides)
	c.absorb()
}

func (c *Client) SignIn(token engine.Token) {
	c.session.SignIn(token)
	signedIn := engine.OAuth2{AccessToken: token.AccessToken, RefreshToken: token.RefreshToken}
	for _, secret := range signedIn.Secrets() {
		c.learnResolved(secretLabel(secret), *secret.Value)
	}
}

func (c *Client) Remember(values map[string]string) {
	c.session.Remember(values)
	c.absorb()
}

func (c *Client) Find(stored runner.Collection, reference string) (runner.Listed, error) {
	return c.catalog.Find(stored, reference)
}

func (c *Client) Text(text string) string {
	return c.guard.Text(text)
}

func (c *Client) Run(ctx context.Context, stored runner.Collection, options runner.Options, observe func(runner.Result)) (runner.Report, error) {
	c.learnAll(options.DataValues())
	options.Keep = c.keeping(options.Keep, c.absorbShared)
	report, err := c.session.Run(ctx, stored, options, func(result runner.Result) {
		c.absorbShared()
		if cleaned, err := redact.Clean(c.guard, result); err == nil {
			observe(cleaned)
		}
	})
	if err != nil {
		return runner.Report{}, err
	}
	c.absorb()
	if err := c.vetSnapshots(report); err != nil {
		return runner.Report{}, err
	}
	cleaned, err := redact.Clean(c.guard, report)
	if err != nil {
		return runner.Report{}, err
	}
	for index := range cleaned.Results {
		cleaned.Results[index].Snapshots = report.Results[index].Snapshots
	}
	return cleaned, nil
}

func (c *Client) vetSnapshots(report runner.Report) error {
	for _, result := range report.Results {
		for _, update := range result.Snapshots {
			if label, found := c.guard.Find(update.Replacement); found {
				return fmt.Errorf("refusing to write the snapshot of %q: it contains the value of %s", result.QualifiedName(), label)
			}
		}
	}
	return nil
}

func Redacting(secrets map[string]bool) func(context.Context, runner.Collection, runner.Options, func(runner.Result)) (runner.Report, error) {
	return func(ctx context.Context, stored runner.Collection, options runner.Options, observe func(runner.Result)) (runner.Report, error) {
		return runRedacted(ctx, stored, options, observe, secrets)
	}
}

func redactedClient(options runner.Options, secrets map[string]bool) (*Client, error) {
	client, err := NewScopedClient(options.Policy(), redact.SecretValues)
	if err != nil {
		return nil, err
	}
	client.MarkSecret(secrets)
	client.AllowProtected(options.AllowProtected)
	return client, nil
}

func runRedacted(ctx context.Context, stored runner.Collection, options runner.Options, observe func(runner.Result), secrets map[string]bool) (runner.Report, error) {
	client, err := redactedClient(options, secrets)
	if err != nil {
		return runner.Report{}, err
	}
	if err := client.EnterFolder(stored, options.Folder, options.Environment, options.Variables); err != nil {
		return runner.Report{}, err
	}
	return client.Run(ctx, stored, options, observe)
}

func (c *Client) RunFlow(ctx context.Context, stored runner.Collection, flow workspace.Flow, options runner.Options, watch runner.FlowWatch) (runner.Report, error) {
	options.Keep = c.keeping(options.Keep, c.absorb)
	report, err := c.session.RunFlow(ctx, stored, flow, options, runner.FlowWatch{
		Result: func(result runner.Result) {
			c.absorb()
			if cleaned, err := redact.Clean(c.guard, result); err == nil && watch.Result != nil {
				watch.Result(cleaned)
			}
		},
		Step: func(event runner.FlowEvent) {
			c.absorb()
			c.learnAll(event.Writes)
			if cleaned, err := redact.Clean(c.guard, event); err == nil && watch.Step != nil {
				watch.Step(cleaned)
			}
		},
	})
	if err != nil {
		return runner.Report{}, err
	}
	c.absorb()
	if report.Flow != nil {
		c.learnAll(report.Flow.Variables)
		c.learnAll(report.Flow.Outputs)
	}
	return redact.Clean(c.guard, report)
}

func RedactingFlow(secrets map[string]bool) func(context.Context, runner.Collection, workspace.Flow, runner.Options, runner.FlowWatch) (runner.Report, error) {
	return func(ctx context.Context, stored runner.Collection, flow workspace.Flow, options runner.Options, watch runner.FlowWatch) (runner.Report, error) {
		client, err := redactedClient(options, secrets)
		if err != nil {
			return runner.Report{}, err
		}
		if err := client.EnterFolder(stored, "", options.Environment, options.Variables); err != nil {
			return runner.Report{}, err
		}
		return client.RunFlow(ctx, stored, flow, options, watch)
	}
}
