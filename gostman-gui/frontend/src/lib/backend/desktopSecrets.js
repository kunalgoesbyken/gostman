import {
  DeleteSecretConnection,
  PairSecretConnection,
  ResolveSecretReferences,
  SaveSecretConnection,
  SecretConnections,
  SecretKinds,
  SetSecretConnectionEnabled,
  TestSecretReference,
  UnlockSecretConnection,
} from '../../../wailsjs/go/secretconn/Connections'
import { messageOf } from '../response/responseError'

const listeners = new Set()

const failing = (call) => async (...args) => {
  try {
    return await call(...args)
  } catch (error) {
    throw new Error(messageOf(error))
  }
}

const announcing = (call) => async (...args) => {
  const result = await call(...args)
  listeners.forEach((listener) => listener())
  return result
}

export const desktopSecrets = {
  kinds: failing(() => SecretKinds()),
  connections: failing(() => SecretConnections()),
  save: announcing(failing((connection) => SaveSecretConnection(connection))),
  remove: announcing(failing((alias) => DeleteSecretConnection(alias))),
  setEnabled: announcing(failing((alias, enabled) => SetSecretConnectionEnabled(alias, enabled))),
  pair: failing((kind) => PairSecretConnection(kind)),
  unlock: failing((connection, password) => UnlockSecretConnection(connection, password)),
  test: failing((reference) => TestSecretReference(reference)),
  resolve: failing((references) => ResolveSecretReferences(references)),
  subscribe: (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}
