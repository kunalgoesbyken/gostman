package core

func (c *Core) OnQuitCancelled(react func()) {
	c.quitMu.Lock()
	defer c.quitMu.Unlock()
	c.quitCancelled = append(c.quitCancelled, react)
}

func (c *Core) QuitCancelled() {
	c.quitMu.Lock()
	reactions := append([]func(){}, c.quitCancelled...)
	c.quitMu.Unlock()
	for _, react := range reactions {
		react()
	}
}
