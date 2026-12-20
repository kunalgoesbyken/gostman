export const RECENT_BODIES = 50
const OLD_BODY_LIMIT = 1024

const detached = (text) => JSON.parse(JSON.stringify(text))

const hasBody = (result) => !result.hasFailed && result.exchange?.response.body.length > OLD_BODY_LIMIT

const lightened = (result) => {
  const { response } = result.exchange
  return { ...result, exchange: { ...result.exchange, response: { ...response, body: detached(response.body.slice(0, OLD_BODY_LIMIT)), truncated: true } } }
}

export function withLightOldBodies(results, firstNew) {
  const from = Math.max(0, firstNew - RECENT_BODIES)
  const to = Math.max(0, results.length - RECENT_BODIES)
  for (let index = from; index < to; index += 1) {
    if (hasBody(results[index])) results[index] = lightened(results[index])
  }
  return results
}
