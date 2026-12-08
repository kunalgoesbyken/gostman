package engine

import (
	_ "embed"
	"encoding/json"
	"math/rand/v2"
	"slices"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/locales"
)

//go:embed conditions.json
var conditionsData []byte

type Preset struct {
	ID        string `json:"id"`
	LatencyMs int    `json:"latencyMs"`
	DownKbps  int    `json:"downKbps"`
	UpKbps    int    `json:"upKbps"`
	DropRate  int    `json:"dropRate"`
	Offline   bool   `json:"offline"`
}

type conditionLimits struct {
	LatencyMs int `json:"latencyMs"`
	Kbps      int `json:"kbps"`
	DropRate  int `json:"dropRate"`
}

type conditionCatalogue struct {
	None    string          `json:"none"`
	Custom  string          `json:"custom"`
	Limits  conditionLimits `json:"limits"`
	Presets []Preset        `json:"presets"`
}

var conditionsCatalogue = loadConditions()

func loadConditions() conditionCatalogue {
	var catalogue conditionCatalogue
	if err := json.Unmarshal(conditionsData, &catalogue); err != nil {
		panic(err)
	}
	return catalogue
}

type Conditions struct {
	Preset    string `json:"preset,omitempty"`
	LatencyMs int    `json:"latencyMs,omitempty"`
	DownKbps  int    `json:"downKbps,omitempty"`
	UpKbps    int    `json:"upKbps,omitempty"`
	DropRate  int    `json:"dropRate,omitempty"`
}

type Profile struct {
	Preset    string
	Offline   bool
	LatencyMs int
	DownKbps  int
	UpKbps    int
	DropRate  int
}

func ConditionsNone() Conditions {
	return Conditions{Preset: conditionsCatalogue.None}
}

func ConditionsCustom(latencyMs, downKbps, upKbps, dropRate int) Conditions {
	return Conditions{Preset: conditionsCatalogue.Custom, LatencyMs: latencyMs, DownKbps: downKbps, UpKbps: upKbps, DropRate: dropRate}
}

func ConditionPresets() []Preset {
	return slices.Clone(conditionsCatalogue.Presets)
}

func (c Conditions) Set() bool {
	return c.Preset != ""
}

func (p Profile) Active() bool {
	return p.Offline || p.LatencyMs > 0 || p.DownKbps > 0 || p.UpKbps > 0 || p.DropRate > 0
}

func (c Conditions) Profile() (Profile, error) {
	limits := conditionsCatalogue.Limits
	switch c.Preset {
	case "", conditionsCatalogue.None:
		return Profile{}, nil
	case conditionsCatalogue.Custom:
		return c.customProfile(limits)
	}
	for _, preset := range conditionsCatalogue.Presets {
		if preset.ID == c.Preset {
			return Profile{Preset: preset.ID, Offline: preset.Offline, LatencyMs: preset.LatencyMs, DownKbps: preset.DownKbps, UpKbps: preset.UpKbps, DropRate: preset.DropRate}, nil
		}
	}
	return Profile{}, locales.Errorf(locales.EngineConditionsUnknownPreset, locales.Params{"preset": c.Preset, "presets": locales.Either(conditionPresetIDs())})
}

func (c Conditions) customProfile(limits conditionLimits) (Profile, error) {
	switch {
	case c.LatencyMs < 0 || c.LatencyMs > limits.LatencyMs:
		return Profile{}, locales.Errorf(locales.EngineConditionsLatencyRange, locales.Params{"max": limits.LatencyMs})
	case c.DownKbps < 0 || c.DownKbps > limits.Kbps:
		return Profile{}, locales.Errorf(locales.EngineConditionsDownRange, locales.Params{"max": limits.Kbps})
	case c.UpKbps < 0 || c.UpKbps > limits.Kbps:
		return Profile{}, locales.Errorf(locales.EngineConditionsUpRange, locales.Params{"max": limits.Kbps})
	case c.DropRate < 0 || c.DropRate > limits.DropRate:
		return Profile{}, locales.Errorf(locales.EngineConditionsDropRange, locales.Params{"max": limits.DropRate})
	}
	return Profile{Preset: c.Preset, LatencyMs: c.LatencyMs, DownKbps: c.DownKbps, UpKbps: c.UpKbps, DropRate: c.DropRate}, nil
}

func conditionPresetIDs() []string {
	ids := []string{conditionsCatalogue.None, conditionsCatalogue.Custom}
	for _, preset := range conditionsCatalogue.Presets {
		ids = append(ids, preset.ID)
	}
	return ids
}

func InheritedConditions(own Conditions, layers []Layer) Conditions {
	if own.Set() {
		return own
	}
	for _, layer := range slices.Backward(layers) {
		if layer.Conditions.Set() {
			return layer.Conditions
		}
	}
	return Conditions{}
}

func ProfileFor(own Conditions, layers []Layer) (Profile, error) {
	profile, err := InheritedConditions(own, layers).Profile()
	return profile.normalized(), err
}

func (p Profile) normalized() Profile {
	if p.Active() {
		return p
	}
	return Profile{}
}

type Chance struct {
	mu   sync.Mutex
	rng  *rand.Rand
	seed uint64
}

func NewChance(seed uint64) *Chance {
	return &Chance{rng: rand.New(rand.NewPCG(seed, seed)), seed: seed}
}

var defaultChance = NewChance(uint64(time.Now().UnixNano()))

func (c *Chance) roll(percent int) bool {
	if percent <= 0 {
		return false
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.rng.IntN(rollSides) < percent
}

func (c *Chance) flip() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.rng.IntN(coinSides) == 0
}

const (
	rollSides = 100
	coinSides = 2
)
