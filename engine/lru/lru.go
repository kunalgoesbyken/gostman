package lru

import "container/list"

type Cache[K comparable, V any] struct {
	limit   int
	order   *list.List
	entries map[K]*list.Element
	evicted func(V)
}

type entry[K comparable, V any] struct {
	key   K
	value V
}

func New[K comparable, V any](limit int, evicted func(V)) *Cache[K, V] {
	return &Cache[K, V]{limit: limit, order: list.New(), entries: map[K]*list.Element{}, evicted: evicted}
}

func (c *Cache[K, V]) Get(key K) (V, bool) {
	element, found := c.entries[key]
	if !found {
		var none V
		return none, false
	}
	c.order.MoveToFront(element)
	return element.Value.(*entry[K, V]).value, true
}

func (c *Cache[K, V]) Put(key K, value V) {
	if element, found := c.entries[key]; found {
		element.Value.(*entry[K, V]).value = value
		c.order.MoveToFront(element)
		return
	}
	c.entries[key] = c.order.PushFront(&entry[K, V]{key: key, value: value})
	if c.order.Len() > c.limit {
		c.evictOldest()
	}
}

func (c *Cache[K, V]) Delete(key K) {
	if element, found := c.entries[key]; found {
		c.order.Remove(element)
		delete(c.entries, key)
	}
}

func (c *Cache[K, V]) evictOldest() {
	oldest := c.order.Back()
	dropped := c.order.Remove(oldest).(*entry[K, V])
	delete(c.entries, dropped.key)
	if c.evicted != nil {
		c.evicted(dropped.value)
	}
}
