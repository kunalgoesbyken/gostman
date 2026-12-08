package main

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"strconv"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
)

type seedFlag struct {
	value uint64
	given bool
}

func (s *seedFlag) String() string {
	return strconv.FormatUint(s.value, 10)
}

func (s *seedFlag) Set(text string) error {
	value, err := strconv.ParseUint(text, 10, 64)
	if err != nil {
		return errors.New("--seed takes a whole number, zero or more")
	}
	s.value, s.given = value, true
	return nil
}

type conditionFlags struct {
	preset   string
	latency  int
	down     int
	up       int
	dropRate int
	seed     seedFlag
}

func (c *conditionFlags) register(flags *flag.FlagSet) {
	flags.StringVar(&c.preset, "network", "", "")
	flags.IntVar(&c.latency, "latency", 0, "")
	flags.IntVar(&c.down, "down", 0, "")
	flags.IntVar(&c.up, "up", 0, "")
	flags.IntVar(&c.dropRate, "drop-rate", 0, "")
	flags.Var(&c.seed, "seed", "")
}

func (c conditionFlags) givesNumbers() bool {
	return c.latency != 0 || c.down != 0 || c.up != 0 || c.dropRate != 0
}

func (c conditionFlags) any() bool {
	return c.preset != "" || c.givesNumbers() || c.seed.given
}

func (c conditionFlags) conditions() (engine.Conditions, error) {
	var chosen engine.Conditions
	switch {
	case c.preset != "" && c.givesNumbers():
		return chosen, errors.New("--network takes a preset on its own; for custom conditions give --latency, --down, --up and --drop-rate without it")
	case c.preset != "":
		chosen = engine.Conditions{Preset: c.preset}
	case c.givesNumbers():
		chosen = engine.ConditionsCustom(c.latency, c.down, c.up, c.dropRate)
	case c.seed.given:
		return chosen, errors.New("--seed needs --network, or --latency, --down, --up or --drop-rate")
	}
	if _, err := chosen.Profile(); err != nil {
		return chosen, err
	}
	return chosen, nil
}

func (c conditionFlags) chance() *engine.Chance {
	if c.seed.given {
		return engine.NewChance(c.seed.value)
	}
	return nil
}

func (c conditionFlags) drawn() uint64 {
	if c.seed.given {
		return c.seed.value
	}
	return uint64(time.Now().UnixNano())
}

func (c *conditionFlags) resolve() (engine.Conditions, *engine.Chance, uint64, error) {
	chosen, err := c.conditions()
	if err != nil || !chosen.Set() {
		return chosen, nil, 0, err
	}
	c.seed.value, c.seed.given = c.drawn(), true
	return chosen, engine.NewChance(c.seed.value), c.seed.value, nil
}

func describeConditions(chosen engine.Conditions, seed uint64, out io.Writer) {
	profile, _ := chosen.Profile()
	if profile.Offline {
		fmt.Fprintf(out, "network conditions: %s (every request fails at once)\n", profile.Preset)
		return
	}
	fmt.Fprintf(out, "network conditions: %s (latency %d ms, down %s, up %s, drop rate %d%%), seed %d; repeat the same drops with --seed %d\n",
		profile.Preset, profile.LatencyMs, speedText(profile.DownKbps), speedText(profile.UpKbps), profile.DropRate, seed, seed)
}

func speedText(kbps int) string {
	if kbps == 0 {
		return "unlimited"
	}
	return fmt.Sprintf("%d kbit/s", kbps)
}
