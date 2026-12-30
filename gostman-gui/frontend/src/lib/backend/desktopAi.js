import { AiCancel, AiCheck, AiComplete, AiKeyStored, AiModels, AiPreview, AiRemoveKey, AiSaveKey } from '../../../wailsjs/go/assist/Assist'
import { KIND_NETWORK, aiError } from '../ai/errors'
import { messageOf } from '../response/responseError'

const answering = (run) => async (...args) => {
  try {
    return await run(...args)
  } catch (error) {
    return { error: aiError(KIND_NETWORK, messageOf(error)) }
  }
}

export const desktopAi = {
  holdsKeyOnDevice: false,
  keyStored: (provider) => AiKeyStored(provider),
  saveKey: (config, key) => AiSaveKey(config, key),
  removeKey: (provider) => AiRemoveKey(provider),
  preview: (provider, prompt, secrets) => AiPreview(provider, prompt, secrets),
  complete: answering((id, config, prompt, secrets, maxTokens) => AiComplete(id, config, prompt, secrets, maxTokens)),
  check: answering((id, config) => AiCheck(id, config)),
  models: answering((id, config) => AiModels(id, config)),
  cancel: (id) => AiCancel(id),
}
