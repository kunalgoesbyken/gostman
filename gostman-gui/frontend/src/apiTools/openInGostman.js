import { clientUrl } from "../lib/data/sharedLink"
import { JSON_TYPE } from "../lib/request/bodyMime"

const COLLECTION_FILE = "gostman-collection.json"

async function exportText(requests, folders) {
  const { exportToGostman } = await import("../lib/data/importExport")
  return JSON.stringify(exportToGostman(requests, folders, []))
}

export async function gostmanLink(requests, folders = []) {
  const [text, share] = await Promise.all([exportText(requests, folders), import("../lib/data/share")])
  const created = await share.createShare(text)
  return share.fitsInLink(created) ? share.shareLink(clientUrl(window.location.origin), created) : ""
}

export function downloadText(name, text, type = JSON_TYPE) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

export async function downloadCollection(requests, folders = []) {
  downloadText(COLLECTION_FILE, await exportText(requests, folders))
}

export function blankTab() {
  const tab = window.open("about:blank", "_blank")
  if (tab) tab.opener = null
  return tab
}

export async function openInGostman(requests, folders = [], tab = null) {
  const link = await gostmanLink(requests, folders)
  if (!link) {
    tab?.close()
    await downloadCollection(requests, folders)
    return { opened: false, link: "" }
  }
  if (tab && !tab.closed) {
    tab.location.href = link
    return { opened: true, link }
  }
  return { opened: false, link }
}
