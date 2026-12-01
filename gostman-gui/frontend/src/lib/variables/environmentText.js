import english from '../../../../../locales/en/environment.json'
import { messages } from '../i18n/core'
import { MAX_EXTENDS_DEPTH } from './environmentChain'

const HIDDEN_VALUE = '••••••••'
const VARIABLES_EXAMPLE = '{{variables}}'

const text = messages('environment', english, (t) => ({
  environment: {
    followed: (name, collection) => (collection ? t('environment.followedFor', { name, collection }) : t('environment.followed', { name })),
    inCollection: (name, collection) => t('environment.inCollection', { name, collection }),
    formatTitle: (type, chord) => t('environment.formatTitle', { type, chord, example: VARIABLES_EXAMPLE }),
    hiddenValue: HIDDEN_VALUE,
    inheritedFrom: (parent) => t('environment.inheritedFrom', { parent }),
    overrideVariable: (name) => t('environment.overrideVariable', { name }),
    describeProblem: ({ kind, environment, at, parent }) => t(`environment.problem.${kind}`, { name: environment.name, at: at.name, parent: parent.name || parent.id, limit: MAX_EXTENDS_DEPTH }),
  },
}))

export const ENVIRONMENT_TEXT = text.environment
export const COLOR_TEXT = text.color
