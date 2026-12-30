const SAVE_DELAY_MS = 400

export function createDeferredSave({ write, onError }) {
  let timer = null

  const cancel = () => {
    clearTimeout(timer)
    timer = null
  }

  async function writeNow() {
    cancel()
    await write()
  }

  async function settle() {
    try {
      await writeNow()
    } catch (error) {
      onError(error)
    }
  }

  function soon() {
    clearTimeout(timer)
    timer = setTimeout(settle, SAVE_DELAY_MS)
  }

  async function beforeLeaving() {
    if (!timer) return
    try {
      await writeNow()
    } catch (error) {
      soon()
      throw error
    }
  }

  return { soon, settle, settlePending: () => (timer ? settle() : undefined), beforeLeaving, cancel }
}
