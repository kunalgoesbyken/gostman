import { Suspense } from 'react'
import { lazyNamed } from '../../../lib/shell/lazyNamed'

const ResponseCompareDialog = lazyNamed(() => import("../ResponseCompareDialog"), 'ResponseCompareDialog')
const AddChecksDialog = lazyNamed(() => import("../../request/AddChecksDialog"), 'AddChecksDialog')

export function PanelDialogs({ shown, comparing, onCloseCompare, isAddingChecks, onCloseChecks }) {
  return (
    <>
      {comparing && (
        <Suspense fallback={null}>
          <ResponseCompareDialog earlier={comparing.earlier} latest={comparing.latest} onClose={onCloseCompare} />
        </Suspense>
      )}
      {isAddingChecks && shown && (
        <Suspense fallback={null}>
          <AddChecksDialog response={shown} onClose={onCloseChecks} />
        </Suspense>
      )}
    </>
  )
}
