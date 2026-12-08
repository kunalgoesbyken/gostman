package main

import (
	"flag"

	"github.com/kunalgoesbyken/gostman/awscreds"
	"github.com/kunalgoesbyken/gostman/engine"
)

type awsAccess struct {
	allowed bool
}

func (a *awsAccess) register(flags *flag.FlagSet) {
	flags.BoolVar(&a.allowed, "allow-aws-profiles", false, "")
}

func (a awsAccess) profiles(network *engine.Network) engine.AWSProfiles {
	if !a.allowed {
		return nil
	}
	return awscreds.New(engine.Policy{Network: network}, true)
}
