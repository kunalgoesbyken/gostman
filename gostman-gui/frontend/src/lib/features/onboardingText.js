import english from '../../../../../locales/en/onboarding.json'
import { messages } from '../i18n/core'
import { STEP_VARIABLE } from './onboarding'
import { EXAMPLE_MISSING_VARIABLE, EXAMPLE_VARIABLE } from '../variables/variableExample'

const text = messages('onboarding', english, (t) => {
  const variable = `onboarding.steps.${STEP_VARIABLE}`

  return {
    onboarding: {
      progress: (done, total) => t('onboarding.progress', { done, total }),
      steps: {
        [STEP_VARIABLE]: {
          get hint() {
            return t(`${variable}.hint`, { example: EXAMPLE_VARIABLE })
          },
          get legend() {
            return [
              { name: EXAMPLE_VARIABLE, look: 'defined', label: t(`${variable}.defined`) },
              { name: EXAMPLE_MISSING_VARIABLE, look: 'missing', label: t(`${variable}.missing`) },
            ]
          },
        },
      },
    },
  }
})

export const ONBOARDING_TEXT = text.onboarding
