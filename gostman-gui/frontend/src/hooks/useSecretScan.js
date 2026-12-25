import { useEffect } from 'react'
import { useStateFor } from './useStateFor'
import { messageOf } from '../lib/response/responseError'

const SCANNING = { report: null, error: '', isScanning: true }

export function useSecretScan(scan, collection, skipExamples) {
  const [state, setState] = useStateFor([scan, collection, skipExamples], SCANNING)

  useEffect(() => {
    let isCurrent = true
    scan.run(collection, skipExamples)
      .then((report) => isCurrent && setState({ report, error: '', isScanning: false }))
      .catch((error) => isCurrent && setState({ report: null, error: messageOf(error), isScanning: false }))
    return () => {
      isCurrent = false
    }
  }, [scan, collection, skipExamples, setState])

  return state
}
