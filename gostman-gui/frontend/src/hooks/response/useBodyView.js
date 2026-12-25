import { useBinaryBody } from './useBinaryBody'
import { useBodyText } from './useBodyText'
import { useOffThreadFormat } from './useOffThreadJson'
import { useTableSource } from './useTableSource'
import { useStateFor } from '../useStateFor'
import { BODY_KINDS } from '../../lib/response/response'
import { viewsFor } from '../../lib/response/bodyViews'

export function useBodyView(response, shown) {
  const [selectedView, setSelectedView] = useStateFor([response], null)
  const [selectedKind, setSelectedKind] = useStateFor([shown], null)
  const parsed = useBodyText(shown, selectedKind)
  const { hasResult, kind, text, isLarge, json, xml } = parsed
  const { formatted, format } = useOffThreadFormat(text)
  const table = useTableSource(text, kind === BODY_KINDS.JSON && (isLarge || json !== null), isLarge)
  const views = viewsFor(kind, text !== '', json !== null || xml !== null || formatted.text !== null, shown, table.lists.length > 0)
  const view = views.includes(selectedView) ? selectedView : views[0]
  const binary = useBinaryBody(hasResult ? shown : null, view)
  const isUnread = (kind === BODY_KINDS.JSON && json === null) || (kind === BODY_KINDS.XML && xml === null)
  const unreadKind = selectedKind && !isLarge && isUnread ? kind : null
  const hasBody = hasResult && kind !== BODY_KINDS.EMPTY
  return { ...parsed, hasBody, formatted, format, table, views, view, binary, unreadKind, chooseView: setSelectedView, chooseKind: setSelectedKind }
}
