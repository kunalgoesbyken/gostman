import { useEffect, useId, useRef, useState } from "react"
import { Keyboard } from "lucide-react"
import { Button } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { Combobox } from "../ui/combobox"
import { toolWindow } from "../../lib/shell/dialogWindows"
import { Dialog, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog"
import { CONTROL_BASE, CONTROL_SIZES, Input } from "../ui/input"
import { GHOST_AT_EDGE, ResizablePane, SPLIT_LIST, SPLIT_PANES } from "../ui/panel"
import { EDGE_END } from "../../hooks/usePaneResize"
import { useStateFor } from "../../hooks/useStateFor"
import { PREFERENCES_PANE } from "../../lib/shell/layout"
import { INTERFACE_MODES } from "../../lib/appearance/interfaceModes"
import { Select } from "../ui/select"
import { AiSection } from "./AiSection"
import { DataSection } from "./DataSection"
import { PrivacySection } from "./PrivacySection"
import { NoTimeoutToggle } from "../request/NoTimeoutToggle"
import { UpdatesSection } from "./UpdatesSection"
import { ChoiceRow, PreferenceGroup, PreferenceRow, optionsOf } from "./PreferenceRows"
import { ThemeSection } from "./ThemeSection"
import { SidebarViewsGroup } from "./SidebarViewsGroup"
import { RichText } from "../ui/richText"
import { useAppStore } from "../../store/appStore"
import { awaitsRestart, useWindowFrame } from "../../hooks/useWindowFrame"
import { isFontInstalled, sortedFamilies } from "../../lib/appearance/fonts"
import { formatBytes } from "../../lib/byteSize"
import { formatNumber, formatPercent } from "../../lib/i18n/format"
import { HISTORY_BYTES, KEPT_BODY_BYTES } from "../../lib/response/historyBudget"
import { SYSTEM_LANGUAGE, languageChoices, languageName, resolveLanguage } from "../../lib/i18n/languages"
import { resetPreferencesSection, switchLanguage } from "../../lib/i18n/switchLanguage"
import { openExternal } from "../../lib/about"
import { ORIENTATION, moveFocus } from "../../lib/tree/rovingFocus"
import { scrollIntoStrip } from "../../lib/tabs/scrollIntoStrip"
import {
  BUILT_IN_TIMEOUT_SECONDS, DENSITIES, EDITOR_FONT_SIZES, EDITOR_KEYS, FONT_NAME_LENGTH, HISTORY_CALLS, HISTORY_ENTRIES, KEPT_RESPONSE_MEGABYTES, KEPT_RESPONSES, REQUEST_TIMEOUT_SECONDS,
  RESPONSE_LAYOUTS, TAB_PLACEMENTS, TEXT_SCALES, canResetPreferences, updatePreferences, usePreferences,
} from "../../lib/appearance/preferences"
import { SECTION_AI, SECTION_APPEARANCE, SECTION_DATA, SECTION_FONTS, SECTION_LANGUAGE, SECTION_PRIVACY, SECTION_REQUESTS, SECTION_THEME, SECTION_UPDATES, selectPreferencesSection, usePreferencesSection } from "../../lib/appearance/preferencesSection"
import { AUTHOR_LIMIT } from "../../lib/request/notes"
import { PREFERENCES_TEXT } from "../../lib/appearance/preferencesText"
import { TRANSLATE_URL, TRANSLATIONS_ISSUE_URL } from "../../lib/siteLinks"
import { cn } from "../../lib/utils"
import { TEXT_LINK, rowClass } from "../ui/interactive"

const { fields, groups, sections } = PREFERENCES_TEXT

const PREFERENCES_WINDOW = toolWindow("preferences")
const SECTION_KEYS = { selector: "[role=tab]", orientation: ORIENTATION.both, activate: true }

function FontRow({ label, hint, name, isCode, suggestions, preferences }) {
  const saved = preferences[name]
  const [draft, setDraft] = useStateFor([saved], saved)
  const isMissing = saved !== "" && !isFontInstalled(saved)

  const change = (event) => {
    setDraft(event.target.value)
    updatePreferences({ [name]: event.target.value.trim() })
  }

  return (
    <PreferenceRow label={label} hint={isMissing ? PREFERENCES_TEXT.fontMissing : hint}>
      <Combobox
        aria-label={label}
        aria-invalid={isMissing}
        suggestions={suggestions}
        maxLength={FONT_NAME_LENGTH}
        spellCheck={false}
        placeholder={PREFERENCES_TEXT.defaultFont}
        value={draft}
        onChange={change}
        onBlur={() => setDraft(saved)}
        className={cn("w-48", isCode && "font-mono")}
      />
    </PreferenceRow>
  )
}

function useInstalledFonts(listFonts) {
  const [fonts, setFonts] = useState([])
  const [status, setStatus] = useState("")

  const load = () =>
    listFonts()
      .then((families) => {
        setFonts(sortedFamilies(families))
        setStatus(PREFERENCES_TEXT.fontsSuggested)
      })
      .catch(() => setStatus(PREFERENCES_TEXT.fontsDenied))

  return { fonts, status, load: listFonts ? load : null }
}

const isWithin = ({ min, max }, number) => Number.isInteger(number) && number >= min && number <= max

const digitsOnly = (text) => {
  const digits = text.replace(/\D/g, "")
  return digits === "" ? "" : String(Number(digits))
}

const NUMBER_FIELD = "flex w-36 items-center gap-1.5 focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-ring focus-within:[outline-style:solid]"

function NumberRow({ label, hint, suffix, range, value, disabled = false, onCommit }) {
  const [draft, setDraft] = useStateFor([value], String(value))
  const isValid = draft !== "" && isWithin(range, Number(draft))

  const change = (event) => {
    const digits = digitsOnly(event.target.value)
    setDraft(digits)
    if (digits !== "" && isWithin(range, Number(digits))) onCommit(Number(digits))
  }

  return (
    <PreferenceRow label={label} hint={hint}>
      <span className={cn(CONTROL_BASE, CONTROL_SIZES.sm, NUMBER_FIELD)}>
        <Input
          inputMode="numeric"
          autoComplete="off"
          aria-label={label}
          aria-invalid={!isValid}
          disabled={disabled}
          maxLength={String(range.max).length}
          value={draft}
          onChange={change}
          onBlur={() => setDraft(String(value))}
          className="h-full border-0 px-0 text-end focus-visible:outline-none"
        />
        {suffix && <span className="shrink-0 text-muted-foreground">{suffix}</span>}
      </span>
    </PreferenceRow>
  )
}

const FLAG_CLASS = "h-auto min-h-6 justify-start py-0.5 text-start text-xs text-foreground"

function FlagRow({ label, name, preferences }) {
  return (
    <Checkbox checked={preferences[name]} onChange={(event) => updatePreferences({ [name]: event.target.checked })} className={FLAG_CLASS}>
      {label}
    </Checkbox>
  )
}

const titleBarHint = (frame, failed) => {
  if (failed) return PREFERENCES_TEXT.systemTitleBarFailed
  if (awaitsRestart(frame)) return PREFERENCES_TEXT.systemTitleBarRestart
  return PREFERENCES_TEXT.systemTitleBarHint
}

function SystemTitleBarRow({ windowFrame }) {
  const frame = useWindowFrame(windowFrame)
  const [failed, setFailed] = useState(false)
  const hintId = useId()
  if (!frame?.adjustable) return null

  const change = (event) => {
    setFailed(false)
    windowFrame.setSystemTitleBar(event.target.checked).catch(() => setFailed(true))
  }

  return (
    <div>
      <Checkbox checked={frame.systemTitleBar} onChange={change} aria-describedby={hintId} className={FLAG_CLASS}>
        {fields.systemTitleBar}
      </Checkbox>
      <p id={hintId} role="status" className="ps-[1.375rem] text-2xs text-muted-foreground">{titleBarHint(frame, failed)}</p>
    </div>
  )
}

const percentLabels = () => TEXT_SCALES.map((scale) => ({ value: scale, label: formatPercent(scale / 100) }))

const BASE_FONT_PX = 16
const ZOOM_EXAMPLE = 1.25

const textScaleHint = (scale) => {
  const size = (BASE_FONT_PX * scale) / 100
  return PREFERENCES_TEXT.textScaleHint({ size: formatNumber(size), zoomed: formatNumber(size * ZOOM_EXAMPLE) })
}

function AppearanceSection({ preferences, windowFrame }) {
  return (
    <>
      <ChoiceRow label={fields.interfaceMode} hint={PREFERENCES_TEXT.interfaceHint} name="interfaceMode" options={optionsOf(INTERFACE_MODES, PREFERENCES_TEXT.interfaces)} preferences={preferences} />
      <ChoiceRow label={fields.density} name="density" options={optionsOf(DENSITIES, PREFERENCES_TEXT.densities)} preferences={preferences} />
      <ChoiceRow label={fields.responseLayout} name="responseLayout" options={optionsOf(RESPONSE_LAYOUTS, PREFERENCES_TEXT.layouts)} preferences={preferences} />
      <ChoiceRow label={fields.tabPlacement} hint={PREFERENCES_TEXT.tabPlacementHint} name="tabPlacement" options={optionsOf(TAB_PLACEMENTS, PREFERENCES_TEXT.tabPlacements)} preferences={preferences} />
      <SystemTitleBarRow windowFrame={windowFrame} />
      <SidebarViewsGroup preferences={preferences} />
    </>
  )
}

function FontsSection({ preferences, installedFonts }) {
  return (
    <>
      <ChoiceRow label={fields.textScale} hint={textScaleHint(preferences.textScale)} name="textScale" options={percentLabels()} preferences={preferences} />
      <FontRow label={fields.interfaceFont} hint={PREFERENCES_TEXT.interfaceFontHint} name="interfaceFont" suggestions={installedFonts.fonts} preferences={preferences} />
      <FontRow label={fields.codeFont} hint={PREFERENCES_TEXT.codeFontHint} name="codeFont" isCode suggestions={installedFonts.fonts} preferences={preferences} />
      {installedFonts.load && installedFonts.fonts.length === 0 && (
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={installedFonts.load}>{PREFERENCES_TEXT.suggestFonts}</Button>
        </div>
      )}
      {installedFonts.status && <p role="status" className="text-end text-2xs text-muted-foreground">{installedFonts.status}</p>}
      <NumberRow
        label={fields.editorFontSize}
        hint={PREFERENCES_TEXT.editorFontSizeHint}
        suffix={PREFERENCES_TEXT.pixels}
        range={EDITOR_FONT_SIZES}
        value={preferences.editorFontSize}
        onCommit={(editorFontSize) => updatePreferences({ editorFontSize })}
      />
      <FlagRow label={fields.wrapLines} name="wrapLines" preferences={preferences} />
      <ChoiceRow label={fields.editorKeys} hint={PREFERENCES_TEXT.editorKeysHint} name="editorKeys" options={optionsOf(EDITOR_KEYS, PREFERENCES_TEXT.editorKeysOptions)} preferences={preferences} />
    </>
  )
}

function AuthorRow({ value }) {
  return (
    <PreferenceRow label={fields.authorName} hint={PREFERENCES_TEXT.authorNameHint}>
      <Input aria-label={fields.authorName} value={value} maxLength={AUTHOR_LIMIT} onChange={(event) => updatePreferences({ authorName: event.target.value.trimStart() })} className="w-56" />
    </PreferenceRow>
  )
}

function RequestsSection({ preferences }) {
  return (
    <>
      <PreferenceGroup title={groups.sending}>
        <NumberRow
          label={fields.requestTimeout}
          hint={PREFERENCES_TEXT.timeoutHint(BUILT_IN_TIMEOUT_SECONDS)}
          suffix={PREFERENCES_TEXT.seconds}
          range={REQUEST_TIMEOUT_SECONDS}
          value={preferences.requestTimeoutSeconds}
          disabled={preferences.noRequestTimeout}
          onCommit={(requestTimeoutSeconds) => updatePreferences({ requestTimeoutSeconds })}
        />
        <NoTimeoutToggle checked={preferences.noRequestTimeout} onChange={(noRequestTimeout) => updatePreferences({ noRequestTimeout })} />
      </PreferenceGroup>
      <PreferenceGroup title={groups.saving}>
        <FlagRow label={fields.autoSave} name="autoSave" preferences={preferences} />
        <FlagRow label={fields.confirmCloseTab} name="confirmCloseTab" preferences={preferences} />
      </PreferenceGroup>
      <PreferenceGroup title={groups.history} hint={PREFERENCES_TEXT.historyGroupHint}>
        <NumberRow
          label={fields.historyEntries}
          hint={PREFERENCES_TEXT.historyEntriesHint(formatBytes(HISTORY_BYTES, { trimsZeros: true }))}
          suffix={PREFERENCES_TEXT.requests}
          range={HISTORY_ENTRIES}
          value={preferences.historyEntries}
          onCommit={(historyEntries) => updatePreferences({ historyEntries })}
        />
        <NumberRow
          label={fields.historyCalls}
          hint={PREFERENCES_TEXT.historyCallsHint}
          suffix={PREFERENCES_TEXT.calls}
          range={HISTORY_CALLS}
          value={preferences.historyCalls}
          onCommit={(historyCalls) => updatePreferences({ historyCalls })}
        />
        <FlagRow label={fields.keepResponses} name="keepResponses" preferences={preferences} />
        {preferences.keepResponses && (
          <>
            <NumberRow
              label={fields.keptResponses}
              hint={PREFERENCES_TEXT.keptResponsesHint(formatBytes(KEPT_BODY_BYTES, { trimsZeros: true }))}
              suffix={PREFERENCES_TEXT.responses}
              range={KEPT_RESPONSES}
              value={preferences.keptResponses}
              onCommit={(keptResponses) => updatePreferences({ keptResponses })}
            />
            <NumberRow
              label={fields.keptResponseMegabytes}
              hint={PREFERENCES_TEXT.keptResponseMegabytesHint}
              suffix={PREFERENCES_TEXT.megabytes}
              range={KEPT_RESPONSE_MEGABYTES}
              value={preferences.keptResponseMegabytes}
              onCommit={(keptResponseMegabytes) => updatePreferences({ keptResponseMegabytes })}
            />
          </>
        )}
      </PreferenceGroup>
      <PreferenceGroup title={groups.notes}>
        <AuthorRow value={preferences.authorName} />
      </PreferenceGroup>
    </>
  )
}

function ExternalLink({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={(event) => openExternal(event, href)} className={TEXT_LINK}>
      {children}
    </a>
  )
}

function LanguageHelp() {
  const issue = <ExternalLink key="issue" href={TRANSLATIONS_ISSUE_URL}>{PREFERENCES_TEXT.languageHelpLink}</ExternalLink>
  const weblate = <ExternalLink key="weblate" href={TRANSLATE_URL}>{PREFERENCES_TEXT.languageTranslateLink}</ExternalLink>
  return (
    <p className="text-2xs text-muted-foreground">
      <RichText parts={PREFERENCES_TEXT.languageHelpParts(issue)} /> <RichText parts={PREFERENCES_TEXT.languageTranslateParts(weblate)} />
    </p>
  )
}

function LanguageSection({ preferences }) {
  const [choice, setChoice] = useState(preferences.language)
  const [isSwitching, setIsSwitching] = useState(false)
  const systemName = languageName(resolveLanguage(SYSTEM_LANGUAGE))
  const switching = () => {
    setIsSwitching(true)
    switchLanguage(choice).catch(() => setIsSwitching(false))
  }

  return (
    <>
      <PreferenceRow label={fields.language}>
        <div className="w-56 max-w-full">
          <Select aria-label={fields.language} value={choice} onChange={(event) => setChoice(event.target.value)}>
            <option value={SYSTEM_LANGUAGE}>{PREFERENCES_TEXT.languageSystem({ language: systemName })}</option>
            {languageChoices().map((language) => (
              <option key={language.value} value={language.value} lang={language.value}>{languageName(language.value)}</option>
            ))}
          </Select>
        </div>
      </PreferenceRow>
      {choice !== preferences.language && (
        <PreferenceRow label={PREFERENCES_TEXT.languageSwitchHint}>
          <Button disabled={isSwitching} onClick={switching}>{PREFERENCES_TEXT.languageSwitch}</Button>
        </PreferenceRow>
      )}
      <LanguageHelp />
    </>
  )
}

const section = (id, render, shows = () => true) => ({
  id,
  get title() {
    return sections[id]
  },
  render,
  shows,
})

const SECTIONS = [
  section(SECTION_APPEARANCE, (context) => <AppearanceSection {...context} />),
  section(SECTION_THEME, (context) => <ThemeSection {...context} />),
  section(SECTION_FONTS, (context) => <FontsSection {...context} />),
  section(SECTION_REQUESTS, (context) => <RequestsSection {...context} />),
  section(SECTION_LANGUAGE, (context) => <LanguageSection {...context} />),
  section(SECTION_AI, (context) => <AiSection actions={context.ai} />),
  section(SECTION_PRIVACY, (context) => <PrivacySection {...context} />),
  section(SECTION_UPDATES, (context) => <UpdatesSection updates={context.updates} />, (context) => Boolean(context.updates)),
  section(SECTION_DATA, (context) => <DataSection {...context} />),
]

const sectionsFor = (context) => SECTIONS.filter((section) => section.shows(context))

const sectionById = (shown, id) => shown.find((section) => section.id === id) ?? shown[0]

function SectionTab({ section, isSelected, tabId, panelId, onSelect }) {
  const tabRef = useRef(null)

  useEffect(() => {
    if (isSelected) scrollIntoStrip(tabRef.current)
  }, [isSelected])

  return (
    <button
      ref={tabRef}
      type="button"
      role="tab"
      id={tabId}
      aria-selected={isSelected}
      aria-controls={isSelected ? panelId : undefined}
      tabIndex={isSelected ? 0 : -1}
      onClick={onSelect}
      className={cn(
        "flex h-8 shrink-0 items-center whitespace-nowrap rounded-md px-2.5 text-start text-xs",
        rowClass(isSelected)
      )}
    >
      {section.title}
    </button>
  )
}

export function PreferencesDialog({ listFonts, windowFrame, onCommand, backups, relay, updates, ai, onClose }) {
  const preferences = usePreferences()
  const installedFonts = useInstalledFonts(listFonts)
  const openShortcuts = useAppStore((state) => state.openShortcutsDialog)
  const showConfirm = useAppStore((state) => state.showConfirm)
  const shown = sectionsFor({ updates })
  const selected = sectionById(shown, usePreferencesSection((state) => state.id))
  const confirmReset = () => showConfirm(
    PREFERENCES_TEXT.resetTitle(selected.title),
    PREFERENCES_TEXT.resetMessages[selected.id],
    () => resetPreferencesSection(selected.id),
    null,
    "destructive",
    PREFERENCES_TEXT.resetConfirm
  )
  const baseId = useId()
  const tabIdOf = (section) => `${baseId}-${section.id}-tab`
  const panelId = `${baseId}-panel`

  return (
    <Dialog label={PREFERENCES_TEXT.title} size="lg" floating={PREFERENCES_WINDOW} onClose={onClose}>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{PREFERENCES_TEXT.title}</DialogTitle>
      </DialogHeader>
      <div className={SPLIT_PANES}>
        <ResizablePane pane={PREFERENCES_PANE} edge={EDGE_END} className={SPLIT_LIST}>
        <div
          role="tablist"
          aria-label={PREFERENCES_TEXT.sectionsLabel}
          aria-orientation="vertical"
          onKeyDown={(event) => moveFocus(event, SECTION_KEYS)}
          className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-2 max-sm:flex-row max-sm:overflow-x-auto max-sm:scrollbar-none"
        >
          {shown.map((section) => (
            <SectionTab
              key={section.id}
              section={section}
              isSelected={section.id === selected.id}
              tabId={tabIdOf(section)}
              panelId={panelId}
              onSelect={() => selectPreferencesSection(section.id)}
            />
          ))}
        </div>
        </ResizablePane>
        <div
          key={selected.id}
          role="tabpanel"
          id={panelId}
          aria-labelledby={tabIdOf(selected)}
          className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-6 pb-5 pt-2 [overflow-wrap:anywhere] max-sm:p-4"
        >
          <h3 className="mb-5 flex h-8 items-center text-sm font-semibold max-sm:h-auto">{selected.title}</h3>
          <div className="space-y-4">{selected.render({ preferences, windowFrame, installedFonts, onCommand, backups, relay, updates, ai })}</div>
        </div>
      </div>
      <DialogFooter>
        <Button variant="ghost" className={cn("me-auto", GHOST_AT_EDGE)} onClick={openShortcuts}>
          <Keyboard />
          <span className="max-sm:sr-only">{PREFERENCES_TEXT.shortcuts}</span>
        </Button>
        {canResetPreferences(selected.id) && <Button variant="outline" onClick={confirmReset}>{PREFERENCES_TEXT.reset(selected.title)}</Button>}
        <Button onClick={onClose}>{PREFERENCES_TEXT.close}</Button>
      </DialogFooter>
    </Dialog>
  )
}
