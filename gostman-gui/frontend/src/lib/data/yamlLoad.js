import { parse } from 'yaml'

const LOAD_OPTIONS = { merge: true, logLevel: 'error' }

export const loadYaml = (text) => parse(text, LOAD_OPTIONS)
