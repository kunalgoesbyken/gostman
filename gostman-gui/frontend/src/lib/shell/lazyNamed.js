import { createElement, lazy, useState } from 'react'
import { whenIdle } from '../idle'

export const lazyNamed = (load, name) => lazy(() => load().then((module) => ({ default: module[name] })))

const unwarmed = []

export const lazyDialog = (load, name) => {
  const Lazy = lazyNamed(load, name)
  let Loaded = null
  unwarmed.push(() => load().then((module) => {
    Loaded = module[name]
  }))
  return function LazyDialog(props) {
    const [Component] = useState(() => Loaded ?? Lazy)
    return createElement(Component, props)
  }
}

export function warmDialogs() {
  let cancel = () => {}
  const next = () => {
    const warm = unwarmed.shift()
    if (!warm) return
    warm().catch(() => {}).finally(() => {
      cancel = whenIdle(next)
    })
  }
  cancel = whenIdle(next)
  return () => cancel()
}
