package network

import (
	"sync"

	"github.com/kunalgoesbyken/gostman/awscreds"
	"github.com/kunalgoesbyken/gostman/engine"
)

var awsProfiles struct {
	mu      sync.Mutex
	network *engine.Network
	source  *awscreds.Source
}

func awsSource(policy engine.Policy) engine.AWSProfiles {
	awsProfiles.mu.Lock()
	defer awsProfiles.mu.Unlock()
	if awsProfiles.source == nil || awsProfiles.network != policy.Network {
		awsProfiles.source, awsProfiles.network = awscreds.New(policy, true), policy.Network
	}
	return awsProfiles.source
}
