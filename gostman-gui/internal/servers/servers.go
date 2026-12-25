package servers

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/mock"
	"gostman-gui/internal/collection"
	"gostman-gui/internal/core"
	"gostman-gui/internal/network"
)

type Mock struct {
	core *core.Core
	net  *network.Network
	coll *collection.Collection
	log  *engine.Batcher[mock.Entry]
}

func NewMock(app *core.Core, net *network.Network, coll *collection.Collection) *Mock {
	m := &Mock{core: app, net: net, coll: coll}
	m.log = engine.NewBatcher(m.emitBatch)
	return m
}

type Capture struct {
	core *core.Core
	net  *network.Network
	coll *collection.Collection
}

func NewCapture(app *core.Core, net *network.Network, coll *collection.Collection) *Capture {
	return &Capture{core: app, net: net, coll: coll}
}

type LoadTest struct {
	core *core.Core
	net  *network.Network
}

func NewLoadTest(app *core.Core, net *network.Network) *LoadTest {
	return &LoadTest{core: app, net: net}
}

type Servers struct {
	mock    *Mock
	capture *Capture
	load    *LoadTest
}

func New(mock *Mock, capture *Capture, load *LoadTest) *Servers {
	return &Servers{mock: mock, capture: capture, load: load}
}

func (s *Servers) StopAll() {
	s.mock.StopMock()
	s.capture.StopCapture()
	s.load.StopLoadTest()
}

func (s *Servers) ClearJournal() {
	captureJournal.Clear()
}

func DataFiles() []string {
	return []string{mockAppDataPath(), captureAppDataPath()}
}
