import { useAppStore } from '../../store/appStore'
import { formatNumber } from '../i18n/format'
import { IMPORT_TEXT } from './importText'

const LARGE_IMPORT = 1000
const PAINT_WAIT_MS = 100

const store = () => useAppStore.getState()

const afterPaint = () => new Promise((resolve) => {
  const fallback = setTimeout(resolve, PAINT_WAIT_MS)
  requestAnimationFrame(() => setTimeout(() => {
    clearTimeout(fallback)
    resolve()
  }))
})

const showNotice = (message) => {
  store().showNotice(message)
  return store().notice.id
}

const withdrawNotice = (id) => {
  if (id && store().notice?.id === id) store().dismissNotice()
}

export async function reportingProgress(text, run) {
  let shown = null
  try {
    return await run((done, total) => {
      shown = showNotice(text({ done: formatNumber(done), total: formatNumber(total) }))
    })
  } finally {
    withdrawNotice(shown)
  }
}

export async function addingRequests(count, run) {
  if (count < LARGE_IMPORT) return run()
  const shown = showNotice(IMPORT_TEXT.adding(count))
  try {
    await afterPaint()
    return await run()
  } finally {
    withdrawNotice(shown)
  }
}
