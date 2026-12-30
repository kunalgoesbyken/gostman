import { useState } from "react"
import { MoreHorizontal } from "lucide-react"
import { IconButton } from "../ui/button"
import { ContextMenu } from "../ui/ContextMenu"
import { rowClass } from "../ui/interactive"
import { menuOpener } from "./HistoryRowMenu"
import { isRemoveKey } from "../../lib/shell/shortcuts"
import { ORIENTATION, moveFocus } from "../../lib/tree/rovingFocus"
import { cn } from "../../lib/utils"

const ROW_KEYS = { selector: "[data-entity-row]", orientation: ORIENTATION.vertical }

function EntityRow({ item, icon: Icon, isActive, onOpen, onRemove, onMenu }) {
  const openMenu = menuOpener(item.id, onMenu)
  const handleKeyDown = (event) => {
    if (!isRemoveKey(event)) return
    event.preventDefault()
    onRemove(item.id)
  }
  return (
    <li className="group relative flex items-center" onContextMenu={openMenu}>
      <button
        type="button"
        data-entity-row={item.id}
        aria-current={isActive || undefined}
        onClick={() => onOpen(item.id)}
        onKeyDown={handleKeyDown}
        className={cn("flex h-7 min-w-0 flex-1 items-center gap-2 ps-3 pe-9 text-start text-xs", rowClass(isActive))}
      >
        <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-foreground">{item.name}</span>
        {item.meta && <span className="shrink-0 text-2xs group-focus-within:hidden group-hover:hidden">{item.meta}</span>}
      </button>
      <IconButton
        label={item.actionsLabel}
        icon={MoreHorizontal}
        size="icon-xs"
        onClick={openMenu}
        className="absolute end-1.5 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
      />
    </li>
  )
}

export function EntityList({ label, items, activeId, icon, menuItems, onOpen, onRemove }) {
  const [menu, setMenu] = useState(null)
  return (
    <>
      <ul aria-label={label} onKeyDown={(event) => moveFocus(event, ROW_KEYS)} className="min-h-0 flex-1 overflow-y-auto py-1">
        {items.map((item) => (
          <EntityRow key={item.id} item={item} icon={icon} isActive={item.id === activeId} onOpen={onOpen} onRemove={onRemove} onMenu={(id, position) => setMenu({ id, position })} />
        ))}
      </ul>
      {menu && <ContextMenu position={menu.position} title="" items={menuItems(menu.id)} onClose={() => setMenu(null)} />}
    </>
  )
}
