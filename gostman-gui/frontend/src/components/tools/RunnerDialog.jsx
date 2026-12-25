import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { AlertTriangle, CalendarClock, Check, ChevronDown, ChevronRight, Download, ListChecks, Minus, Play, RotateCw, Square, Upload, X } from "lucide-react"
import { Badge } from "../ui/badge"
import { DisclosureSummary } from "../ui/disclosure"
import { Button } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { CopyTextButton } from "../request/CopyTextButton"
import { CliInstallHint } from "../CliInstallHint"
import { ConditionsBar } from "../conditions/ConditionsFields"
import { FEATURES_TEXT } from "../../lib/features/featuresText"
import { MODELESS_WINDOWS } from "../../lib/shell/dialogWindows"
import { Dialog } from "../ui/dialog"
import { ToolDialogHeader } from "./ToolDialogHeader"
import { RunComparison } from "./RunComparison"
import { FeatureEmpty } from "../features/FeatureEmpty"
import { Input } from "../ui/input"
import { GHOST_AT_EDGE, Toolbar } from "../ui/panel"
import { Select } from "../ui/select"
import { MethodTag } from "../request/MethodTag"
import { TestRow, countPassed } from "../response/TestResults"
import { TagsInput } from "../ui/tagsInput"
import { VirtualList, scrollIndexIntoView } from "../ui/VirtualList"
import { UnresolvedNames, hasUnresolved } from "../variables/UnresolvedNotice"
import { ROOT_ID, buildCollectionTree, listFolders } from "../../lib/tree/collectionTree"
import { DATA_ACCEPT, DATA_FILE_ERROR, dataColumns, iterationCount, MAX_ITERATIONS, readDataFile } from "../../lib/run/runData"
import { parseJsonBody, statusVariant } from "../../lib/response/response"
import { shownMethod } from "../../lib/request/methodLabel"
import { changesData, isGet, requestsInScope } from "../../lib/run/runner"
import { compareRuns } from "../../lib/run/runCompare"
import { NO_CONDITIONS } from "../../lib/conditions/conditions"
import { CONDITIONS_TEXT } from "../../lib/conditions/conditionsText"
import { runCommandLines } from "../../lib/run/runCommand"
import { REPORT_FORMAT_IDS } from "../../lib/run/runReportFormats"
import { isDesktopApp } from "../../lib/shell/platform"
import { folderChain } from "../../lib/variables/variableScopes"
import { RUNNER_TEXT } from "../../lib/run/runnerText"
import { hasExtractMisses, isBadWithoutChecks, needsAttention, summarize } from "../../lib/run/runReport"
import { collectTags } from "../../lib/request/tags"
import { endSummary } from "../../lib/realtime/sse"
import { cn } from "../../lib/utils"
import { useAppStore } from "../../store/appStore"
import { useStateFor } from "../../hooks/useStateFor"
import { HOVER_FILL, HOVER_FILL_ENABLED } from "../ui/interactive"

const PATH_SEPARATOR = " / "
const CHOICE_HEIGHT_PX = 36
const RESULT_PAGE = 200

const toCount = (text) => Math.max(0, Math.trunc(Number(text)) || 0)

function NumberField({ label, className, ...props }) {
  return (
    <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
      {label}
      <Input type="number" className={cn("w-20 font-mono", className)} {...props} />
    </label>
  )
}

function TagFilterField({ label, ...props }) {
  return (
    <div className="flex min-w-[14rem] flex-1 items-center gap-1.5 text-xs text-muted-foreground">
      <span className="shrink-0">{label}</span>
      <TagsInput label={label} {...props} />
    </div>
  )
}

function outcomeIcon(result) {
  if (isBadWithoutChecks(result)) return { Icon: AlertTriangle, tone: "text-warning", label: RUNNER_TEXT.outcomes.unchecked }
  if (result.skipped) return { Icon: Minus, tone: "text-muted-foreground", label: RUNNER_TEXT.outcomes.skipped }
  if (result.handled) return { Icon: RotateCw, tone: "text-warning", label: RUNNER_TEXT.outcomes.handled }
  return result.hasFailed
    ? { Icon: X, tone: "text-destructive", label: RUNNER_TEXT.outcomes.failed }
    : { Icon: Check, tone: "text-success", label: RUNNER_TEXT.outcomes.passed }
}

function ResultSummary({ result }) {
  if (result.skipped) return <span className="truncate text-xs text-muted-foreground">{RUNNER_TEXT.skipped}</span>
  return (
    <>
      {result.tests.length > 0 && (
        <span className="shrink-0 font-mono text-2xs text-muted-foreground">
          {RUNNER_TEXT.tests(countPassed(result.tests), result.tests.length)}
        </span>
      )}
      <span className="shrink-0 font-mono text-2xs text-muted-foreground">{RUNNER_TEXT.duration(result.durationMs)}</span>
      <Badge variant={result.isAnswered ? statusVariant(result) : "serverError"} className="min-w-0 max-w-[40%] shrink font-mono">
        <span className="truncate">{result.status}</span>
      </Badge>
    </>
  )
}

function readableBody(response) {
  const json = parseJsonBody(response.body)
  return json === null ? response.body : JSON.stringify(json, null, 2)
}

function ExchangeDetail({ result }) {
  const passed = result.tests.filter((test) => test.passed)
  const { request, response } = result.exchange
  const url = result.resolvedUrl || request.url
  return (
    <div className="flex flex-col gap-2 pb-1.5 ps-[1.375rem]">
      <p className="truncate font-mono text-2xs text-muted-foreground" title={url}>{url}</p>
      {passed.length > 0 && (
        <ul>
          {passed.map((test, index) => <TestRow key={index} result={test} />)}
        </ul>
      )}
      {response.body ? (
        <pre dir="ltr" className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-muted/40 p-2 font-mono text-2xs text-foreground">{readableBody(response)}</pre>
      ) : (
        <p className="text-xs text-muted-foreground">{RUNNER_TEXT.emptyBody}</p>
      )}
      {response.truncated && <p className="text-xs text-muted-foreground">{RUNNER_TEXT.truncated}</p>}
    </div>
  )
}

export const ResultRow = memo(function ResultRow({ result }) {
  const { Icon, tone, label } = outcomeIcon(result)
  const [isOpen, setIsOpen] = useState(false)
  const failures = result.tests.filter((test) => !test.passed)
  const detail = result.skipped || result.error
  const streamNote = result.streamEnd ? endSummary({ endReason: result.streamEnd }) : ""
  const canExpand = Boolean(result.exchange)
  const Chevron = isOpen ? ChevronDown : ChevronRight

  return (
    <li className="border-b border-border [contain-intrinsic-size:auto_2.25rem] [content-visibility:auto]">
      <button
        type="button"
        disabled={!canExpand}
        aria-expanded={canExpand ? isOpen : undefined}
        onClick={() => setIsOpen(!isOpen)}
        className={`flex min-h-9 w-full flex-wrap items-center gap-x-2 gap-y-0.5 px-4 py-1 text-start ${HOVER_FILL_ENABLED} disabled:cursor-default`}
      >
        <Icon aria-hidden="true" className={cn("h-3.5 w-3.5 shrink-0", tone)} />
        <span className="sr-only">{label}</span>
        <MethodTag method={shownMethod(result)} className="w-12" />
        {result.iteration > 0 && <span className="shrink-0 font-mono text-2xs text-muted-foreground">#{result.iteration}</span>}
        {result.attempts > 1 && <span className="shrink-0 font-mono text-2xs text-muted-foreground">{RUNNER_TEXT.attempt(result.attempt, result.attempts)}</span>}
        <span title={`${result.name}\n${result.url}`} className="min-w-[5rem] flex-1 truncate text-xs text-foreground">{result.name}</span>
        <ResultSummary result={result} />
        {canExpand && <Chevron className="h-3.5 w-3.5 shrink-0 text-muted-foreground rtl:-scale-x-100" />}
      </button>
      <div className="px-4">
        {result.handled && <p className="pb-1.5 ps-[1.375rem] text-xs text-warning">{result.handled}</p>}
        {detail && <p className="whitespace-pre-line pb-1.5 ps-[1.375rem] text-xs text-muted-foreground">{detail}</p>}
        {hasUnresolved(result.unresolved) && (
          <p className="pb-1.5 ps-[1.375rem] text-xs text-warning">
            <UnresolvedNames names={result.unresolved} isFailed={!result.isAnswered} />
          </p>
        )}
        {streamNote && <p className="pb-1.5 ps-[1.375rem] text-xs text-muted-foreground">{streamNote}</p>}
        {hasExtractMisses(result) && result.extractMisses.map((miss) => (
          <p key={miss.name} className="pb-1.5 ps-[1.375rem] text-xs text-warning">{RUNNER_TEXT.extractNote(miss)}</p>
        ))}
        {failures.length > 0 && (
          <ul className="pb-1.5 ps-[1.375rem]">
            {failures.map((test, index) => <TestRow key={index} result={test} />)}
          </ul>
        )}
        {isOpen && <ExchangeDetail result={result} />}
      </div>
    </li>
  )
})

function ResultList({ results, onlyProblems }) {
  const [shown, setShown] = useState(RESULT_PAGE)
  const listed = useMemo(() => results.flatMap((result, index) => (!onlyProblems || needsAttention(result) ? [{ result, index }] : [])), [results, onlyProblems])
  const hidden = listed.length - shown
  return (
    <>
      <ul aria-label={RUNNER_TEXT.results}>
        {listed.slice(0, shown).map(({ result, index }) => <ResultRow key={index} result={result} />)}
      </ul>
      {listed.length === 0 && <p className="px-4 py-3 text-xs text-muted-foreground">{RUNNER_TEXT.noProblems}</p>}
      {hidden > 0 && (
        <div className="flex justify-center py-2">
          <Button variant="ghost" size="sm" onClick={() => setShown(shown + RESULT_PAGE)}>{RUNNER_TEXT.showMore(hidden)}</Button>
        </div>
      )}
    </>
  )
}

function idleTitle(isRunning, total) {
  if (isRunning) return RUNNER_TEXT.running
  return total === 0 ? RUNNER_TEXT.nothingToRun : RUNNER_TEXT.nothingRun
}

function describeRun(results, { selected, scoped }, isRunning, iterations) {
  const total = selected * iterations
  if (results.length === 0) return RUNNER_TEXT.inScope(selected, scoped, iterations)
  const { passed, failed, skipped, badStatusNoChecks, extractMisses } = summarize(results, total)
  return RUNNER_TEXT.progress({ isRunning, done: passed + failed, total, passed, failed, skipped, unchecked: badStatusNoChecks, extractMisses })
}

function RequestChoice({ request, index, path, isChecked, onToggle }) {
  return (
    <div role="listitem" className="border-b border-border" style={{ height: CHOICE_HEIGHT_PX }}>
      <label className={`flex h-full cursor-pointer items-center gap-2 px-4 ${HOVER_FILL}`}>
        <input type="checkbox" checked={isChecked} aria-label={RUNNER_TEXT.includeRequest(request.name)} onChange={onToggle} data-choice={index} className="h-3.5 w-3.5 shrink-0 accent-primary" />
        <MethodTag method={shownMethod(request)} className="w-12" />
        <span title={`${request.name}
${request.url}`} className="min-w-0 truncate text-xs text-foreground">{request.name}</span>
        {path && <span className="min-w-0 flex-1 truncate text-2xs text-muted-foreground max-sm:hidden">{path}</span>}
      </label>
    </div>
  )
}

const folderPathCaches = new WeakMap()

function folderPathOf(folders, folderId) {
  if (!folderPathCaches.has(folders)) folderPathCaches.set(folders, new Map())
  const paths = folderPathCaches.get(folders)
  if (!paths.has(folderId)) paths.set(folderId, folderChain(folders, folderId).map((folder) => folder.name).join(PATH_SEPARATOR))
  return paths.get(folderId)
}

function RequestChoices({ scoped, folders, excluded, selected, onChange }) {
  const scopedIds = useMemo(() => new Set(scoped.map((request) => request.id)), [scoped])
  const indexById = useMemo(() => new Map(scoped.map((request, index) => [request.id, index])), [scoped])
  const listRef = useRef(null)
  const [focusTarget, setFocusTarget] = useState(null)
  const changing = useMemo(() => scoped.filter((request) => !excluded.has(request.id) && changesData(request)).length, [scoped, excluded])
  const isGetOnly = scoped.every((request) => excluded.has(request.id) === !isGet(request))
  const toggle = (id) => onChange(excluded.has(id) ? [...excluded].filter((other) => other !== id) : [...excluded, id])
  const renderRow = (request) => (
    <RequestChoice key={request.id} request={request} index={indexById.get(request.id)} path={folderPathOf(folders, request.folderId)} isChecked={!excluded.has(request.id)} onToggle={() => toggle(request.id)} />
  )

  useLayoutEffect(() => {
    if (focusTarget === null) return
    listRef.current?.querySelector(`[data-choice="${focusTarget.index}"]`)?.focus()
  }, [focusTarget])

  function moveFocus(event) {
    if (event.key !== "Tab" || !event.target.hasAttribute("data-choice")) return
    const next = Number(event.target.dataset.choice) + (event.shiftKey ? -1 : 1)
    if (next < 0 || next >= scoped.length) return
    event.preventDefault()
    scrollIndexIntoView(listRef.current, next, CHOICE_HEIGHT_PX)
    setFocusTarget({ index: next })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col [overflow-wrap:anywhere]">
      <div className="flex h-8 shrink-0 items-center gap-1 border-b border-border bg-background ps-4 pe-2">
        <p role="status" className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{RUNNER_TEXT.selected(selected, scoped.length)}</p>
        <Button variant="ghost" size="sm" disabled={isGetOnly} onClick={() => onChange([...[...excluded].filter((id) => !scopedIds.has(id)), ...scoped.filter((request) => !isGet(request)).map((request) => request.id)])}>{RUNNER_TEXT.onlyGet}</Button>
        <Button variant="ghost" size="sm" disabled={selected === scoped.length} onClick={() => onChange([...excluded].filter((id) => !scopedIds.has(id)))}>{RUNNER_TEXT.selectAll}</Button>
        <Button variant="ghost" size="sm" disabled={selected === 0} onClick={() => onChange([...new Set([...excluded, ...scopedIds])])}>{RUNNER_TEXT.selectNone}</Button>
      </div>
      {changing > 0 && <p className="shrink-0 border-b border-border px-4 py-1 text-xs text-warning">{RUNNER_TEXT.changing(changing)}</p>}
      <VirtualList role="list" aria-label={RUNNER_TEXT.selection} items={scoped} rowHeight={CHOICE_HEIGHT_PX} renderRow={renderRow} scrollRef={listRef} onKeyDown={moveFocus} className="min-h-0 flex-1" />
    </div>
  )
}

function CoverageSection({ coverage }) {
  const note = (item) => [
    !item.covered && RUNNER_TEXT.coverageNotCalled,
    item.covered && item.responses.some((response) => !response.covered) && RUNNER_TEXT.coverageMissing({ codes: item.responses.filter((response) => !response.covered).map((response) => response.code).join(", ") }),
    item.undocumented.length > 0 && RUNNER_TEXT.coverageUndocumented({ codes: item.undocumented.join(", ") }),
  ].filter(Boolean).join(" · ")

  return (
    <details className="border-b border-border">
      <summary className={`flex min-h-9 cursor-pointer flex-wrap items-center gap-x-3 px-4 py-1 text-xs ${HOVER_FILL}`}>
        <span className="font-medium text-foreground">{RUNNER_TEXT.coverageTitle}</span>
        <span className="text-muted-foreground">{RUNNER_TEXT.coverageOperations({ covered: coverage.operations.covered, total: coverage.operations.total, percent: coverage.operations.percent })}</span>
        <span className="text-muted-foreground">{RUNNER_TEXT.coverageResponses({ covered: coverage.responses.covered, total: coverage.responses.total, percent: coverage.responses.percent })}</span>
      </summary>
      <ul className="pb-1.5">
        {coverage.items.map((item) => (
          <li key={`${item.method} ${item.path}`} className="flex flex-wrap items-center gap-x-2 px-4 py-0.5 text-xs">
            {item.covered ? <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-success" /> : <X aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-destructive" />}
            <MethodTag method={item.method} className="w-12" />
            <span className="min-w-0 truncate font-mono text-foreground">{item.path}</span>
            <span className="text-muted-foreground">{note(item)}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}

function RunResults({ results, isRunning, total, coverage, finished, comparison, starts, onlyProblems }) {
  if (results.length === 0) {
    const isNothingToRun = total === 0 && !isRunning
    return (
      <FeatureEmpty
        surface={isNothingToRun ? "runner" : undefined}
        icon={ListChecks}
        title={idleTitle(isRunning, total)}
        description={isNothingToRun ? RUNNER_TEXT.nothingToRunHint : RUNNER_TEXT.idle}
      />
    )
  }
  return (
    <>
      {coverage && <CoverageSection coverage={coverage} />}
      {finished && <RunComparison comparison={comparison} />}
      <ResultList key={`${starts}-${onlyProblems}`} results={results} onlyProblems={onlyProblems} />
    </>
  )
}

function ResultControls({ hasResults, isRunning, isChoosing, onlyProblems, onOnlyProblemsChange, showChoices, onToggleChoices }) {
  if (!hasResults) return null
  return (
    <>
      {!isChoosing && (
        <Checkbox checked={onlyProblems} title={RUNNER_TEXT.problemsOnlyHint} onChange={(event) => onOnlyProblemsChange(event.target.checked)}>
          {RUNNER_TEXT.problemsOnly}
        </Checkbox>
      )}
      <Button variant="ghost" size="sm" disabled={isRunning} onClick={onToggleChoices}>
        {showChoices ? RUNNER_TEXT.showResults : RUNNER_TEXT.chooseRequests}
      </Button>
    </>
  )
}

function TerminalSection({ commands }) {
  return (
    <details className="group shrink-0 border-t border-border text-xs text-muted-foreground">
      <DisclosureSummary className={`min-h-8 py-1 ps-4 pe-2 font-medium text-foreground ${HOVER_FILL}`}>{RUNNER_TEXT.terminalTitle}</DisclosureSummary>
      <div className="flex max-h-40 flex-col gap-1.5 overflow-y-auto py-1.5 ps-4 pe-2">
        <span>{RUNNER_TEXT.cliLine}</span>
        {commands === null ? (
          <p>{RUNNER_TEXT.cliUnsafe}</p>
        ) : commands.map(({ shell, command }) => (
          <div key={shell} className="flex items-start gap-2">
            <span className="w-28 shrink-0">{RUNNER_TEXT.shells[shell]}</span>
            <code dir="ltr" className="min-w-0 flex-1 whitespace-pre-wrap break-all font-mono">{command}</code>
            <CopyTextButton text={command} />
          </div>
        ))}
        <CliInstallHint lead={FEATURES_TEXT.cliInstallLead} />
      </div>
    </details>
  )
}

const RUNNER_WINDOW = MODELESS_WINDOWS.runner

export function RunnerDialog({ folders, requests, actions }) {
  const runner = useAppStore((s) => s.runner)
  const [folderId, setFolderId] = useState(runner.folderId)
  const [delayMs, setDelayMs] = useState(0)
  const [stopOnFailure, setStopOnFailure] = useState(false)
  const fileInput = useRef(null)
  const [parallel, setParallel] = useState(1)
  const [iterationLimit, setIterationLimit] = useState(0)
  const [rows, setRows] = useState([])
  const [dataName, setDataName] = useState("")
  const [dataError, setDataError] = useState("")
  const [conditions, setConditions] = useState(NO_CONDITIONS)
  const [includeTags, setIncludeTags] = useState([])
  const [excludeTags, setExcludeTags] = useState([])

  const scopes = useMemo(() => listFolders(buildCollectionTree(folders, [])), [folders])
  const knownTags = useMemo(() => collectTags([...requests, ...folders]), [requests, folders])
  const tagFilter = useMemo(() => ({ include: includeTags, exclude: excludeTags }), [includeTags, excludeTags])
  const sharedOrder = useAppStore((s) => s.sharedOrder)
  const excludedIds = useAppStore((s) => s.runExclusions[folderId])
  const setRunExclusions = useAppStore((s) => s.setRunExclusions)
  const [showChoices, setShowChoices] = useState(true)
  const [onlyProblems, setOnlyProblems] = useState(false)
  const [reportFormat, setReportFormat] = useState(REPORT_FORMAT_IDS[0])
  const scoped = useMemo(() => requestsInScope({ folders, requests, sharedOrder }, folderId, tagFilter), [folders, requests, sharedOrder, folderId, tagFilter])
  const excluded = useMemo(() => new Set(excludedIds), [excludedIds])
  const requestCount = useMemo(() => scoped.filter((request) => !excluded.has(request.id)).length, [scoped, excluded])
  const { isRunning, results, starts, finished } = runner
  const runHistory = useAppStore((s) => s.runHistory)
  const comparison = useMemo(() => {
    const { previous, latest } = runHistory
    if (!previous || latest?.finished !== finished) return null
    return compareRuns(previous, latest)
  }, [runHistory, finished])
  const hasOperations = !isRunning && results.some((result) => result.operation)
  const [coverage, setCoverage] = useStateFor([hasOperations, results], null)

  useEffect(() => {
    if (!hasOperations) return undefined
    let isCurrent = true
    actions.runCoverage(results).then((found) => isCurrent && setCoverage(found))
    return () => { isCurrent = false }
  }, [hasOperations, results, actions, setCoverage])
  const iterations = iterationCount(rows, iterationLimit)
  const columns = useMemo(() => dataColumns(rows), [rows])
  const total = requestCount * iterations
  const showsTerminal = !isDesktopApp() && results.length > 0 && !isRunning
  const terminalCommands = showsTerminal
    ? runCommandLines({ folderName: scopes.find((scope) => scope.folder.id === folderId)?.folder.name ?? ROOT_ID, dataName, iterations: iterationLimit, parallel, conditions, format: reportFormat })
    : null
  const isChoosing = scoped.length > 0 && !isRunning && (results.length === 0 || showChoices)

  async function chooseData(event) {
    const [file] = event.target.files
    event.target.value = ""
    if (!file) return
    try {
      setRows(await readDataFile(file))
      setDataName(file.name)
      setDataError("")
    } catch (error) {
      setDataError(error instanceof SyntaxError ? DATA_FILE_ERROR.unreadable : error.message)
    }
  }

  function clearData() {
    setRows([])
    setDataName("")
    setDataError("")
  }

  return (
    <Dialog label={RUNNER_TEXT.title} size="lg" floating={RUNNER_WINDOW} onClose={actions.closeRunner}>
      <ToolDialogHeader featureId="runner" onClose={actions.closeRunner}>
      </ToolDialogHeader>
      <Toolbar className="h-auto flex-wrap py-1.5">
        <div className="w-48 shrink-0">
          <Select value={folderId} disabled={isRunning} onChange={(event) => setFolderId(event.target.value)} aria-label={RUNNER_TEXT.scope}>
            <option value={ROOT_ID}>{RUNNER_TEXT.allRequests}</option>
            {scopes.map(({ folder, path }) => (
              <option key={folder.id} value={folder.id}>{path.join(PATH_SEPARATOR)}</option>
            ))}
          </Select>
        </div>
        <NumberField
          label={RUNNER_TEXT.delay}
          min={0}
          step={100}
          value={delayMs || ""}
          placeholder="0"
          disabled={isRunning}
          onChange={(event) => setDelayMs(toCount(event.target.value))}
        />
        <Checkbox checked={stopOnFailure} disabled={isRunning} onChange={(event) => setStopOnFailure(event.target.checked)}>
          {RUNNER_TEXT.stopOnFailure}
        </Checkbox>
        <div className="ms-auto">
          {isRunning ? (
            <Button variant="destructive" size="sm" onClick={actions.stopRun}>
              <Square />
              {RUNNER_TEXT.stop}
            </Button>
          ) : (
            <Button size="sm" disabled={total === 0} onClick={() => { setShowChoices(false); setOnlyProblems(false); actions.startRun({ folderId, delayMs, stopOnFailure, parallel, rows, iterations: iterationLimit, tagFilter, conditions }) }}>
              <Play />
              {RUNNER_TEXT.run}
            </Button>
          )}
        </div>
      </Toolbar>
      <Toolbar className="h-auto flex-wrap py-1.5">
        <input ref={fileInput} type="file" accept={DATA_ACCEPT} hidden onChange={chooseData} />
        <Button variant="ghost" size="sm" className={GHOST_AT_EDGE} disabled={isRunning} onClick={() => fileInput.current.click()}>
          <Upload />
          {RUNNER_TEXT.dataFile}
        </Button>
        {dataName && (
          <Button variant="ghost" size="sm" disabled={isRunning} onClick={clearData} aria-label={RUNNER_TEXT.clearData}>
            <X />
            {dataName} · {RUNNER_TEXT.rows(rows.length)}
          </Button>
        )}
        <div className="flex items-center gap-2">
          <NumberField
            label={RUNNER_TEXT.iterations}
            min={0}
            max={MAX_ITERATIONS}
            value={iterationLimit || ""}
            placeholder={String(iterationCount(rows, 0))}
            disabled={isRunning}
            onChange={(event) => setIterationLimit(Math.min(MAX_ITERATIONS, toCount(event.target.value)))}
          />
          <NumberField
            label={RUNNER_TEXT.parallel}
            min={1}
            value={parallel > 1 ? parallel : ""}
            placeholder="1"
            disabled={isRunning}
            onChange={(event) => setParallel(Math.max(1, toCount(event.target.value)))}
          />
        </div>
        <ConditionsBar value={conditions} unsetLabel={CONDITIONS_TEXT.saved} label={CONDITIONS_TEXT.runLabel} disabled={isRunning} onChange={setConditions} />
      </Toolbar>
      {knownTags.length > 0 && (
        <Toolbar className="h-auto flex-wrap py-1.5">
          <TagFilterField label={RUNNER_TEXT.includeTags} placeholder={RUNNER_TEXT.anyTag} value={includeTags} onChange={setIncludeTags} suggestions={knownTags} disabled={isRunning} />
          <TagFilterField label={RUNNER_TEXT.excludeTags} placeholder={RUNNER_TEXT.noTag} value={excludeTags} onChange={setExcludeTags} suggestions={knownTags} disabled={isRunning} />
        </Toolbar>
      )}
      {dataError && <p role="alert" className="shrink-0 px-4 py-1 text-xs text-destructive">{dataError}</p>}
      {!dataError && columns.length > 0 && <p className="shrink-0 px-4 py-1 text-xs text-muted-foreground">{RUNNER_TEXT.dataOverrides(columns)}</p>}
      {isChoosing ? (
        <RequestChoices scoped={scoped} folders={folders} excluded={excluded} selected={requestCount} onChange={(ids) => setRunExclusions(folderId, ids)} />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto [overflow-wrap:anywhere]">
          <RunResults results={results} isRunning={isRunning} total={total} coverage={coverage} finished={finished} comparison={comparison} starts={starts} onlyProblems={onlyProblems} />
        </div>
      )}
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-2 gap-y-1 border-t border-border py-1 ps-4 pe-2">
        <p role="status" className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground">
          {describeRun(results, { selected: requestCount, scoped: scoped.length }, isRunning, iterations)}
        </p>
        <ResultControls
          hasResults={results.length > 0}
          isRunning={isRunning}
          isChoosing={isChoosing}
          onlyProblems={onlyProblems}
          onOnlyProblemsChange={setOnlyProblems}
          showChoices={showChoices}
          onToggleChoices={() => setShowChoices(!showChoices)}
        />
        <Button variant="ghost" size="sm" onClick={() => actions.scheduleRun(folderId, { name: dataName, rows: dataName ? rows : undefined })}>
          <CalendarClock />
          {RUNNER_TEXT.schedule}
        </Button>
        <div className="w-24 shrink-0">
          <Select value={reportFormat} aria-label={RUNNER_TEXT.reportFormat} onChange={(event) => setReportFormat(event.target.value)}>
            {REPORT_FORMAT_IDS.map((id) => <option key={id} value={id}>{RUNNER_TEXT.formats[id]}</option>)}
          </Select>
        </div>
        <Button variant="ghost" size="sm" disabled={isRunning || results.length === 0} onClick={() => actions.downloadRunReport(reportFormat)}>
          <Download />
          {RUNNER_TEXT.report}
        </Button>
      </div>
      {showsTerminal && <TerminalSection commands={terminalCommands} />}
    </Dialog>
  )
}
