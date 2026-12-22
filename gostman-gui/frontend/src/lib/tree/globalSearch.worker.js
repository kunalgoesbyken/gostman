import { searchDocuments } from './globalSearch'

const stored = new Map()

self.onmessage = ({ data }) => {
  try {
    data.upserts.forEach(([id, document]) => stored.set(id, document))
    const kept = new Set(data.order)
    stored.forEach((_, id) => {
      if (!kept.has(id)) stored.delete(id)
    })
    self.postMessage(searchDocuments(data.order.map((id) => stored.get(id)), data.query))
  } catch (error) {
    self.postMessage({ failure: error.message })
  }
}
