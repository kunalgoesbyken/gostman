import { useState } from "react"
import { useBrowserOs } from "../../hooks/useBrowserOs"
import { PACKAGE_MANAGERS, packageManagerFor } from "./packageManagers"
import { TerminalBlock } from "./TerminalBlock"
import { TerminalTabs } from "./TerminalTabs"

const tabsOf = (installs) => installs.map((install) => ({ id: install.id, content: install.label }))

export function InstallCommands({ installs = PACKAGE_MANAGERS, what = "Gostman", className }) {
  const os = useBrowserOs()
  const [chosenId, setChosenId] = useState(null)
  const active = installs.find((install) => install.id === chosenId) ?? packageManagerFor(os, installs)

  const header = <TerminalTabs label="Package manager" value={active.id} onChange={setChosenId} items={tabsOf(installs)} />

  return (
    <div className={className}>
      <TerminalBlock header={header} lines={active.lines} label={`Install ${what} with ${active.label}`} />
    </div>
  )
}
