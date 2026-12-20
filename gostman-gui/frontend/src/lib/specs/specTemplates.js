import blank from './templates/blank.yaml?raw'
import resource from './templates/resource.yaml?raw'
import strategies from './templates/strategies.yaml?raw'

export const SPEC_TEMPLATES = { strategies, resource, blank }

export const TEMPLATE_IDS = Object.keys(SPEC_TEMPLATES)

export const DEFAULT_TEMPLATE = TEMPLATE_IDS[0]
