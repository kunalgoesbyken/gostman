package agent

import (
	"math"

	"github.com/kunalgoesbyken/gostman/engine"
)

const timingsPrecision = 100

type Timings struct {
	DNSMs       float64 `json:"dnsMs,omitempty"`
	ConnectMs   float64 `json:"connectMs,omitempty"`
	TLSMs       float64 `json:"tlsMs,omitempty"`
	FirstByteMs float64 `json:"firstByteMs,omitempty"`
	DownloadMs  float64 `json:"downloadMs,omitempty"`
}

func timingsOf(timeline *engine.Timeline) *Timings {
	if timeline == nil {
		return nil
	}
	var total engine.Phases
	for _, hop := range timeline.Hops {
		total.DNSMs += hop.Phases.DNSMs
		total.ConnectMs += hop.Phases.ConnectMs
		total.TLSMs += hop.Phases.TLSMs
		total.FirstByteMs += hop.Phases.FirstByteMs
		total.DownloadMs += hop.Phases.DownloadMs
	}
	timings := Timings{
		DNSMs:       roundedMs(total.DNSMs),
		ConnectMs:   roundedMs(total.ConnectMs),
		TLSMs:       roundedMs(total.TLSMs),
		FirstByteMs: roundedMs(total.FirstByteMs),
		DownloadMs:  roundedMs(total.DownloadMs),
	}
	if timings == (Timings{}) {
		return nil
	}
	return &timings
}

func roundedMs(value float64) float64 {
	return math.Round(value*timingsPrecision) / timingsPrecision
}
