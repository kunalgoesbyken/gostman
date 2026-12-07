import { ChevronRight, Compass, FolderOpen, FolderPlus, Import, Terminal, X } from "lucide-react"
import { GettingStartedChecklist, useOnboardingProgress } from "./GettingStarted"
import { Button } from "../ui/button"
import { DisclosureSummary } from "../ui/disclosure"
import { SegmentedControl } from "../ui/segmented"
import { focusAddress } from "../../lib/shell/panes"
import { INTERFACE_BASIC, INTERFACE_FULL } from "../../lib/appearance/interfaceModes"
import { updatePreferences, usePreferences } from "../../lib/appearance/preferences"
import { RELAY_LOCAL, useRelayStore } from "../../lib/storage/relay"
import { shortcutRows } from "../../lib/shell/shortcuts"
import { cn } from "../../lib/utils"
import { SHORTCUT_IDS } from "../../lib/features/welcome"
import { WELCOME_TEXT as TEXT } from "../../lib/features/welcomeText"
import { shownFeatures } from "../../lib/features/featureIndex"
import { FEATURES_TEXT } from "../../lib/features/featuresText"
import { useAppStore } from "../../store/appStore"
import { HOVER_FILL } from "../ui/interactive"

const BLOCK = "py-4"
const COLUMNS = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] gap-x-10 gap-y-6"

function Section({ title, className, children }) {
  return (
    <section aria-label={title} className={cn("flex flex-col gap-2", className)}>
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}

function ActionRow({ icon: Icon, title, hint, onClick }) {
  return (
    <li>
      <button type="button" onClick={onClick} className={`flex w-full items-start gap-3 rounded-md px-2 py-1 text-start ${HOVER_FILL}`}>
        <span className="flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground">
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span className="block text-xs font-medium leading-5">{title}</span>
          <span className="block text-xs text-muted-foreground">{hint}</span>
        </span>
        <ChevronRight aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground rtl:-scale-x-100" />
      </button>
    </li>
  )
}

function OtherWays({ actions }) {
  const openExplore = useAppStore((s) => s.openExplore)
  return (
    <Section title={TEXT.otherTitle}>
      <ul className="-mx-2 flex flex-col gap-0.5">
        <ActionRow icon={Compass} title={TEXT.exploreTitle} hint={FEATURES_TEXT.exploreHint(shownFeatures().length)} onClick={() => openExplore()} />
        <ActionRow icon={Import} title={TEXT.importTitle} hint={TEXT.importHint} onClick={actions.openImport} />
        {actions.storage && (
          <ActionRow icon={FolderOpen} title={TEXT.folderTitle} hint={TEXT.folderHint} onClick={actions.storage.openFolder} />
        )}
        <ActionRow icon={FolderPlus} title={TEXT.collectionTitle} hint={TEXT.collectionHint} onClick={() => actions.createFolder()} />
        <ActionRow icon={Terminal} title={TEXT.curlTitle} hint={TEXT.curlHint} onClick={focusAddress} />
      </ul>
    </Section>
  )
}

function InterfaceChoice() {
  const { interfaceMode } = usePreferences()
  const options = [
    { value: INTERFACE_BASIC, label: TEXT.interfaceBasic },
    { value: INTERFACE_FULL, label: TEXT.interfaceFull },
  ]
  return (
    <Section title={TEXT.interfaceTitle}>
      <p className="max-w-[26rem] text-xs [text-wrap:pretty] text-muted-foreground">{TEXT.interfaceHint}</p>
      <div>
        <SegmentedControl label={TEXT.interfaceTitle} options={options} value={interfaceMode} onChange={(value) => updatePreferences({ interfaceMode: value })} />
      </div>
    </Section>
  )
}

function Shortcuts() {
  const { shortcuts } = usePreferences()
  const rows = shortcutRows(shortcuts).filter((row) => SHORTCUT_IDS.includes(row.id) && row.keys)
  if (rows.length === 0) return null
  return (
    <details className={cn("group max-sm:hidden", BLOCK)}>
      <DisclosureSummary className="text-sm font-semibold">{TEXT.shortcutsTitle}</DisclosureSummary>
      <dl className="grid grid-cols-[minmax(0,1fr)_max-content] items-center gap-x-6 gap-y-1.5 pt-3">
        {rows.map((row) => (
          <div key={row.id} className="contents">
            <dt className="text-xs [overflow-wrap:anywhere]">{row.label}</dt>
            <dd className="flex">
              <kbd className="flex-1 justify-center">{row.keys}</kbd>
            </dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

export function WelcomePanel({ actions, relay, onDismiss }) {
  const progress = useOnboardingProgress()
  const usesHostedRelay = useRelayStore((state) => state.mode !== RELAY_LOCAL)

  return (
    <section aria-label={TEXT.title} data-pane="request" className="min-h-0 flex-1 overflow-y-auto border-t border-border">
      <div className="mx-auto flex max-w-4xl flex-col divide-y divide-border px-6 py-4 max-sm:px-4">
        <header className="flex items-start gap-3 pb-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1 pt-1">
            <h2 className="text-lg font-semibold [text-wrap:balance]">{TEXT.title}</h2>
            <p className="text-xs text-muted-foreground">{TEXT.intro}</p>
            {relay && usesHostedRelay && <p className="max-w-[26rem] pt-1 text-xs [text-wrap:pretty] text-muted-foreground">{TEXT.hostedRelayNote}</p>}
          </div>
          <Button variant="ghost" size="sm" title={TEXT.dismiss} onClick={onDismiss} className="text-muted-foreground"><X aria-hidden="true" />{TEXT.skip}</Button>
        </header>
        <div className={BLOCK}>
          <InterfaceChoice />
        </div>

        <div className={cn(COLUMNS, BLOCK)}>
          <div className="min-w-0">
            <GettingStartedChecklist progress={progress} onBegin={actions.beginOnboardingStep} />
          </div>
          <OtherWays actions={actions} />
        </div>
        <Shortcuts />
      </div>
    </section>
  )
}
