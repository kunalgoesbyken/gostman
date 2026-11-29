import { lazy } from 'react'

export const lazyNamed = (load, name) => lazy(() => load().then((module) => ({ default: module[name] })))
