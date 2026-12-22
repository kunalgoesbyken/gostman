import JsonWorker from './json.worker.js?worker'
import { createWorkerClient } from './workerClient'
import { filterAllowance } from '../scripting/limits'

const client = createWorkerClient(JsonWorker)

export const formatJsonText = (text) => client.run('format', { text }).then((result) => result.text)

export function filterJsonText(text, path, withValue) {
  const allowance = filterAllowance()
  const deadline = {
    limit: allowance.limit,
    get outcome() {
      return { active: true, error: allowance.message }
    },
  }
  return client.run('filter', { text, path, withValue }, deadline)
}
