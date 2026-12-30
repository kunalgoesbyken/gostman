package mock

import (
	"fmt"
	"math/rand/v2"
	"net/http"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/loopback"
)

const (
	defaultFault = http.StatusInternalServerError
	slowChunks   = 10
)

var (
	HighestDelayMs = defaults.HighestDelayMs
	highestPercent = defaults.HighestPercent
)

type Dice struct {
	mu  sync.Mutex
	rng *rand.Rand
}

func NewDice(first, second uint64) *Dice {
	return &Dice{rng: rand.New(rand.NewPCG(first, second))}
}

func (d *Dice) below(limit int) int {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.rng.IntN(limit)
}

func (d *Dice) Roll(percent int) bool {
	return percent > 0 && d.below(highestPercent) < percent
}

func (d *Dice) Between(low, high int) int {
	if high <= low {
		return low
	}
	return low + d.below(high-low+1)
}

func (b Behavior) isZero() bool {
	return b == Behavior{}
}

func (b Behavior) validate() error {
	for _, value := range []int{b.DelayMs, b.DelayMaxMs, b.SlowBodyMs} {
		if value < 0 || value > HighestDelayMs {
			return fmt.Errorf("delays must be between 0 and %d ms", HighestDelayMs)
		}
	}
	if b.DelayMaxMs != 0 && b.DelayMaxMs < b.DelayMs {
		return fmt.Errorf("the longest delay must not be shorter than the shortest")
	}
	return b.Fault.Check()
}

func (f Fault) Check() error {
	if f.Percent < 0 || f.Percent > highestPercent {
		return fmt.Errorf("the fault rate must be between 0 and %d percent", highestPercent)
	}
	switch f.Kind {
	case "", FaultStatus, FaultReset, FaultEmpty:
	default:
		return fmt.Errorf("unknown fault kind %q", f.Kind)
	}
	if f.Status != 0 && (f.Status < http.StatusBadRequest || f.Status > highestStatus) {
		return fmt.Errorf("the fault status must be between %d and %d", http.StatusBadRequest, highestStatus)
	}
	return nil
}

func (f Fault) Mode() string {
	if f.Kind == "" {
		return FaultStatus
	}
	return f.Kind
}

func (f Fault) Code() int {
	if f.Status == 0 {
		return defaultFault
	}
	return f.Status
}

func (b Behavior) delay(random *Dice) time.Duration {
	return time.Duration(random.Between(b.DelayMs, b.DelayMaxMs)) * time.Millisecond
}

func (b Behavior) slowBody() time.Duration {
	return time.Duration(b.SlowBodyMs) * time.Millisecond
}

func (s Settings) validate() error {
	if err := loopback.CheckPort(s.Port); err != nil {
		return err
	}
	if err := s.validateOrigins(); err != nil {
		return err
	}
	return s.Behavior.validate()
}
