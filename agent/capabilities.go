package agent

import (
	"errors"
	"slices"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/mcpclient"
	"github.com/kunalgoesbyken/gostman/workspace"
)

type capability struct {
	held          func(request workspace.Request) bool
	touched       func(arguments saveArguments) bool
	saveRefusal   string
	importRefusal string
}

var capabilities = []capability{
	{
		held:          func(request workspace.Request) bool { return mcpclient.IsCommand(request.URL) },
		touched:       func(arguments saveArguments) bool { return arguments.URL != nil || arguments.Headers != nil },
		saveRefusal:   "Not saved: a stdio: address runs a command on this computer, so only a person sets its command and environment, in the Gostman app.",
		importRefusal: "Not imported: it holds requests that run local commands (stdio: addresses), so only the developer can import it, in the app or with gostman import.",
	},
	{
		held: func(request workspace.Request) bool {
			return engine.IsRawMethod(request.Method) || engine.IsSocketAddress(request.URL)
		},
		touched: func(arguments saveArguments) bool {
			return arguments.Method != nil || arguments.URL != nil || arguments.Body != nil || arguments.BodyType != nil
		},
		saveRefusal:   "Not saved: TCP, UDP, NATS and MQTT requests open network connections on this computer, so only a person sets them, in the Gostman app.",
		importRefusal: "Not imported: it holds TCP, UDP, NATS or MQTT requests, which open network connections from this computer, so only the developer can import it, in the app or with gostman import.",
	},
}

func refuseCapabilities(request workspace.Request, arguments saveArguments) error {
	for _, rule := range capabilities {
		if rule.held(request) && rule.touched(arguments) {
			return errors.New(rule.saveRefusal)
		}
	}
	return nil
}

func refuseImportedCapabilities(requests []workspace.Request) error {
	for _, rule := range capabilities {
		if slices.ContainsFunc(requests, rule.held) {
			return errors.New(rule.importRefusal)
		}
	}
	return nil
}
