import { OAUTH_TEXT } from '../auth/oauthText.js'
import { MINUTE_MS } from '../time.js'

export const OAUTH_CALLBACK_PATH = '/oauth-callback'

const CHANNEL_NAME = 'gostman-oauth'
const POPUP_FEATURES = 'popup,width=520,height=680'
const SIGN_IN_TIMEOUT_MS = 5 * MINUTE_MS
const TEXT = OAUTH_TEXT.popup

let cancelPending = () => {}

export const isOAuthCallback = () => window.location.pathname === OAUTH_CALLBACK_PATH

export function relayOAuthCallback() {
  const channel = new BroadcastChannel(CHANNEL_NAME)
  const fragment = new URLSearchParams(window.location.hash.slice(1))
  channel.postMessage({ ...Object.fromEntries(fragment), ...Object.fromEntries(new URLSearchParams(window.location.search)) })
  channel.close()
  window.close()
}

function readAnswer(answer, issuer, implicit) {
  if (issuer && answer.iss && answer.iss !== issuer) throw new Error(TEXT.wrongIssuer(answer.iss, issuer))
  if (answer.error) throw new Error(TEXT.refused(answer.error_description || answer.error))
  if (implicit) {
    if (!answer.access_token) throw new Error(TEXT.noAccessToken)
    return { accessToken: answer.access_token, idToken: answer.id_token ?? '', expiresIn: answer.expires_in ?? '', issuer: answer.iss ?? '' }
  }
  if (!answer.code) throw new Error(TEXT.noCode)
  return { code: answer.code, issuer: answer.iss ?? '' }
}

export function signInWithPopup(url, state, issuer = '', implicit = false) {
  cancelPending()
  const popup = window.open(url, CHANNEL_NAME, POPUP_FEATURES)
  if (!popup) return Promise.reject(new Error(TEXT.blocked))

  return new Promise((resolve, reject) => {
    const channel = new BroadcastChannel(CHANNEL_NAME)
    let timer = 0
    const settle = (finish) => (value) => {
      clearTimeout(timer)
      channel.close()
      cancelPending = () => {}
      finish(value)
    }
    const fail = settle(reject)
    const succeed = settle(resolve)

    timer = setTimeout(() => fail(new Error(TEXT.timedOut)), SIGN_IN_TIMEOUT_MS)
    cancelPending = () => {
      popup.close()
      fail(new Error(OAUTH_TEXT.cancelled))
    }
    channel.onmessage = (event) => {
      if (event.data?.state !== state) return
      try {
        succeed(readAnswer(event.data, issuer, implicit))
      } catch (error) {
        fail(error)
      }
    }
  })
}

export const cancelOAuthPopup = () => cancelPending()
