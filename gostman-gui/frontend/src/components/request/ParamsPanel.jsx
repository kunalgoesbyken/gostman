import { useMemo } from "react"
import { Panel } from "../ui/panel"
import { KeyValueEditor } from "./KeyValueEditor"
import { readParamRows, writeParamRows } from "../../lib/request/queryString"
import { REQUEST_TABS_TEXT } from "../../lib/request/requestTabsText"

export function ParamsPanel({ url, queryParams, onChange }) {
  const rows = useMemo(() => readParamRows(url, queryParams), [url, queryParams])

  return (
    <Panel>
      <KeyValueEditor rows={rows} onChange={(next) => onChange(writeParamRows(url, next))} keyLabel={REQUEST_TABS_TEXT.paramLabel} hint={REQUEST_TABS_TEXT.paramsNote} />
    </Panel>
  )
}
