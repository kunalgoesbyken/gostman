package core

import "strings"

func (c *Core) Announce(notice string) {
	c.noticeMu.Lock()
	defer c.noticeMu.Unlock()
	c.notice = strings.TrimSpace(c.notice + "\n\n" + notice)
}

func (c *Core) TakeNotice() string {
	c.noticeMu.Lock()
	defer c.noticeMu.Unlock()
	notice := c.notice
	c.notice = ""
	return notice
}
