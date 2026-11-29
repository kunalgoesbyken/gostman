import { Suspense, useState } from "react"
import { ListPlus } from "lucide-react"
import { Button } from "../ui/button"
import { RESPONSE_CHECKS_TEXT } from "../../lib/request/checksText"
import { canProposeChecks } from "../../lib/response/responseChecks"
import { selectActiveTab, useAppStore } from "../../store/appStore"
import { lazyNamed } from "../../lib/shell/lazyNamed"

const AddChecksDialog = lazyNamed(() => import("./AddChecksDialog"), "AddChecksDialog")

export function AddChecksAction() {
  const response = useAppStore((s) => selectActiveTab(s)?.response)
  const [isOpen, setIsOpen] = useState(false)
  if (!canProposeChecks(response)) return null

  return (
    <>
      <Button variant="outline" size="sm" title={RESPONSE_CHECKS_TEXT.button} onClick={() => setIsOpen(true)}>
        <ListPlus />
        <span className="max-sm:sr-only">{RESPONSE_CHECKS_TEXT.button}</span>
      </Button>
      {isOpen && (
        <Suspense fallback={null}>
          <AddChecksDialog response={response} onClose={() => setIsOpen(false)} />
        </Suspense>
      )}
    </>
  )
}
