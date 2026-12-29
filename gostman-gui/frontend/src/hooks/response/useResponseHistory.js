import { useState } from 'react'
import { RESPONSE_TEXT } from '../../lib/response/responseText'
import { useAppStore } from '../../store/appStore'

const HISTORY_TEXT = RESPONSE_TEXT.history

const MENU_GAP_PX = 4

export function useResponseHistory({ earlier, response, history, historyEntry, onExportHar, onForgetKept, onRemoveHistory }) {
  const { comparison, choose } = earlier
  const showNotice = useAppStore((state) => state.showNotice)
  const [menu, setMenu] = useState(null)
  const [comparing, setComparing] = useState(null)

  const toggleMenu = (event) => {
    const { left, bottom } = event.currentTarget.getBoundingClientRect()
    setMenu(menu ? null : { x: left, y: bottom + MENU_GAP_PX })
  }

  const startCompare = async () => {
    if (!comparison) {
      showNotice(HISTORY_TEXT.compareNeedsTwo)
      return
    }
    const [earlierEntry, latest] = await comparison.read()
    if (earlierEntry && latest) setComparing({ earlier: earlierEntry, latest })
    else showNotice(HISTORY_TEXT.compareGone)
  }

  const compare = comparison ? { isLatestShown: comparison.isLatestShown, onSelect: startCompare } : null
  const actions = {
    exportHar: onExportHar && (() => onExportHar(history)),
    forget: onForgetKept,
    clearRequest: onRemoveHistory && historyEntry ? () => onRemoveHistory(historyEntry.id) : null,
  }

  return { menu, comparing, compare, actions, onBack: response ? () => choose(null) : null, toggleMenu, closeMenu: () => setMenu(null), startCompare, closeCompare: () => setComparing(null) }
}
