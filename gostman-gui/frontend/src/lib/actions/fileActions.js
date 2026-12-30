import { textToBase64 } from '../base64'
import { HAR_FILE_NAME, historyToHar } from '../data/harExport'
import { bodyBase64, downloadName, mimeType, sentFileName } from '../response/response'
import { csvHeaders } from '../response/callDisplay'
import { CALLS_FILE_NAME, callsCsv } from '../response/callsCsv'
import { CSV_MEDIA_TYPE } from '../response/csv'
import { shownUrl } from '../shownUrl'
import { selectResolvedVariables } from '../../store/selectors'
import { WORKSPACE_ACTIONS_TEXT as TEXT } from '../workspaceActionsText'
import { JSON_TYPE } from '../request/bodyMime'

export function createFileActions({ backend, store, activeTab, attempt }) {
  const download = attempt(TEXT.saveFileFailed, async () => {
    const { response } = activeTab()
    await backend.saveFile(downloadName(response), bodyBase64(response), mimeType(response))
  })

  const saveSentBody = attempt(TEXT.saveFileFailed, (sent) => backend.saveFile(sentFileName(sent), bodyBase64(sent), mimeType(sent)))

  const saveBase64File = attempt(TEXT.saveFileFailed, (name, base64, mime) => backend.saveFile(name, base64, mime))

  const saveTextFile = attempt(TEXT.saveFileFailed, (name, text, mime) => (
    backend.saveFile(name, textToBase64(text), mime)
  ))

  const exportCalls = (rows) => {
    const resolved = selectResolvedVariables(store())
    return saveTextFile(CALLS_FILE_NAME, callsCsv(rows, csvHeaders(), (entry) => shownUrl(entry.url, resolved, entry.auth)), CSV_MEDIA_TYPE)
  }

  const exportHistoryHar = (history) => saveTextFile(HAR_FILE_NAME, JSON.stringify(historyToHar(history, __APP_VERSION__), null, 2), JSON_TYPE)

  return { download, saveSentBody, saveBase64File, saveTextFile, exportCalls, exportHistoryHar }
}
