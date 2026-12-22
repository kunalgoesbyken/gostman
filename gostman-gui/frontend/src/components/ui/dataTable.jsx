import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { IconButton } from "./button"
import { ContextMenu } from "./ContextMenu"
import { copyToClipboard, useClipboardCopy } from "../../hooks/useClipboardCopy"
import { cn } from "../../lib/utils"
import { ROW_INSET } from "./panel"

const CELL = `truncate ${ROW_INSET} py-1.5 text-start`
const HEADER_CELL = `whitespace-normal ${ROW_INSET} py-1.5 text-start align-bottom [overflow-wrap:anywhere]`
const ACTION_CELL = "w-9 px-1 text-end"
const MENU_GAP_PX = 4
const REVEAL_ON_ROW = "opacity-0 focus-visible:opacity-100 aria-expanded:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100"

const textOf = (column, row) => (column.text ? column.text(row) : row[column.key])

function CopyAllButton({ copy }) {
  const { copied, copy: copyAll } = useClipboardCopy(copy.allText)
  return <IconButton label={copied ? copy.copiedLabel : copy.allLabel} icon={copied ? Check : Copy} size="icon-xs" onClick={copyAll} />
}

function CopyRowButton({ copy, row }) {
  const [menu, setMenu] = useState(null)
  const items = copy.items(row).map((item) => ({ id: item.id, label: item.label, onSelect: () => copyToClipboard(item.text) }))
  const toggle = (event) => {
    const { left, bottom } = event.currentTarget.getBoundingClientRect()
    setMenu(menu ? null : { x: left, y: bottom + MENU_GAP_PX })
  }
  return (
    <>
      <IconButton label={copy.label} icon={Copy} size="icon-xs" aria-haspopup="menu" aria-expanded={Boolean(menu)} onClick={toggle} className={REVEAL_ON_ROW} />
      {menu && <ContextMenu position={menu} items={items} onClose={() => setMenu(null)} />}
    </>
  )
}

export function DataTable({ columns, rows, copy }) {
  return (
    <table className="w-full table-fixed border-collapse text-xs">
      <thead className="sticky top-0 bg-background">
        <tr className="border-b border-border">
          {columns.map((column) => (
            <th
              key={column.header}
              title={column.header}
              className={cn(HEADER_CELL, "text-2xs font-medium uppercase tracking-wide text-muted-foreground", column.width)}
            >
              {column.header}
            </th>
          ))}
          {copy && <th className={cn(ACTION_CELL, "align-middle")}><CopyAllButton copy={copy} /></th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index} className="group border-b border-border">
            {columns.map((column) => (
              <td key={column.header} title={textOf(column, row)} className={cn(CELL, "font-mono text-muted-foreground", column.cellClassName)}>
                {textOf(column, row)}
              </td>
            ))}
            {copy && <td className={ACTION_CELL}><CopyRowButton copy={copy} row={row} /></td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
