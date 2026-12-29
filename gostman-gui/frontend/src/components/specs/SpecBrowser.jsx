import { useCallback, useEffect, useMemo, useState } from "react"
import { FileJson, Search, Send } from "lucide-react"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { EmptyState } from "../ui/emptyState"
import { ROW_INSET, ResizablePane, SPLIT_LIST, SPLIT_PANES } from "../ui/panel"
import { EDGE_END } from "../../hooks/usePaneResize"
import { useLatest } from "../../hooks/useLatest"
import { useStateFor } from "../../hooks/useStateFor"
import { SPEC_PANE } from "../../lib/shell/layout"
import { Tabs, TabsList, TabsTrigger } from "../ui/tabs"
import { LIST_ROW_HEIGHT_PX, VirtualList } from "../ui/VirtualList"
import { SkeletonLines } from "../ui/skeleton"
import { MethodTag } from "../request/MethodTag"
import { SchemaTree } from "../response/SchemaTree"
import { SearchField } from "../sidebar/SearchField"
import { SpecLint } from "./SpecLint"
import { SPEC_TEXT } from "../../lib/specs/specText"
import { cn } from "../../lib/utils"
import { RowButton } from "../ui/interactive"

const TAB_OPERATIONS = "operations"
const TAB_MODELS = "models"
const TAB_LINT = "lint"
const UNTAGGED = ""

const matches = (query) => (...fields) => fields.some((field) => field?.toLocaleLowerCase().includes(query))

function groupRows(summary, query) {
  const needle = query.trim().toLocaleLowerCase()
  const test = matches(needle)
  const visible = summary.operations.filter((operation) => (
    needle === "" || test(operation.key, operation.summary, operation.operationId, ...(operation.tags || []))
  ))
  const groups = new Map()
  visible.forEach((operation) => {
    const tag = operation.tags?.[0] ?? UNTAGGED
    groups.set(tag, [...(groups.get(tag) || []), operation])
  })
  const order = [...summary.tags.map((tag) => tag.name), UNTAGGED].filter((tag) => groups.has(tag))
  return order.flatMap((tag) => [{ kind: "tag", key: `tag:${tag}`, tag }, ...groups.get(tag).map((operation) => ({ kind: "op", key: operation.key, operation }))])
}

function OperationRow({ row, isActive, onSelect }) {
  if (row.kind === "tag") {
    return (
      <div style={{ height: LIST_ROW_HEIGHT_PX }} className={cn("flex items-center text-xs font-semibold text-foreground", ROW_INSET)}>
        <span className="truncate">{row.tag || SPEC_TEXT.untagged}</span>
      </div>
    )
  }
  const { operation } = row
  return (
    <RowButton
      selected={isActive}
      style={{ height: LIST_ROW_HEIGHT_PX }}
      onClick={() => onSelect(operation)}
      title={operation.summary || operation.key}
      className={cn("gap-2 text-xs", ROW_INSET)}
    >
      <MethodTag method={operation.method} className="w-12" />
      <span dir="ltr" className={cn("truncate", operation.deprecated && "line-through")}>{operation.path}</span>
    </RowButton>
  )
}

function Section({ title, children }) {
  return (
    <section className="space-y-2 pt-4">
      <h3 className="text-xs font-semibold text-foreground">{title}</h3>
      {children}
    </section>
  )
}

function Example({ text }) {
  if (!text) return null
  return <pre dir="ltr" className="max-h-48 overflow-auto rounded-md border border-border p-2 font-mono text-2xs">{text}</pre>
}

function Bodies({ bodies }) {
  return bodies.map((body) => (
    <div key={body.contentType} className="space-y-2">
      <Badge variant="outline">{body.contentType}</Badge>
      {body.schema && <SchemaTree node={body.schema} />}
      <Example text={body.example} />
    </div>
  ))
}

function OperationDetail({ detail, onSend }) {
  const { operation } = detail
  return (
    <div className="p-4">
      <div className="flex items-start gap-2">
        <MethodTag method={operation.method} className="pt-0.5" />
        <h2 className="min-w-0 flex-1 font-mono text-sm [overflow-wrap:anywhere]"><bdi dir="ltr">{operation.path}</bdi></h2>
        <Button size="sm" onClick={onSend}>
          <Send className="rtl:-scale-x-100" />
          {SPEC_TEXT.sendToTab}
        </Button>
      </div>
      {operation.deprecated && <Badge className="mt-2">{SPEC_TEXT.deprecated}</Badge>}
      {operation.summary && <p className="pt-2 text-xs font-medium">{operation.summary}</p>}
      {detail.description && <p className="whitespace-pre-wrap pt-2 text-xs text-muted-foreground">{detail.description}</p>}
      {detail.security.length > 0 && (
        <Section title={SPEC_TEXT.security}>
          {detail.security.map((entry) => <p key={entry} className="text-xs">{entry}</p>)}
        </Section>
      )}
      {detail.parameters.length > 0 && (
        <Section title={SPEC_TEXT.parameters}>
          {detail.parameters.map((parameter) => (
            <SchemaTree key={`${parameter.in}:${parameter.name}`} node={{ ...parameter.schema, name: `${parameter.name} (${parameter.in})`, required: parameter.required, description: parameter.description || parameter.schema.description }} />
          ))}
        </Section>
      )}
      {detail.bodies.length > 0 && (
        <Section title={SPEC_TEXT.requestBody}>
          <Bodies bodies={detail.bodies} />
        </Section>
      )}
      {detail.responses.length > 0 && (
        <Section title={SPEC_TEXT.responses}>
          {detail.responses.map((response) => (
            <div key={response.status} className="space-y-2">
              <p className="text-xs"><span className="font-mono font-semibold">{response.status}</span> {response.description}</p>
              <Bodies bodies={response.bodies} />
            </div>
          ))}
        </Section>
      )}
    </div>
  )
}

const NOT_LOADED = { load: undefined, value: null, error: "" }
const IDLE = { value: null, error: "", isLoading: false }

function useLoaded(load) {
  const [settled, setSettled] = useStateFor([load === null], NOT_LOADED)
  useEffect(() => {
    if (load === null) return undefined
    let isCurrent = true
    load().then(
      (value) => isCurrent && setSettled({ load, value, error: "" }),
      (error) => isCurrent && setSettled({ load, value: null, error: error.message }),
    )
    return () => {
      isCurrent = false
    }
  }, [load, setSettled])
  if (load === null) return IDLE
  const isLoading = settled.load !== load
  return { value: settled.value, error: isLoading ? "" : settled.error, isLoading }
}

function Status({ state, keepsStale = false, children }) {
  if (state.isLoading && !(keepsStale && state.value)) {
    return <SkeletonLines label={SPEC_TEXT.loading} lines={6} className="p-4" />
  }
  if (state.error) return <p role="alert" className="p-4 text-xs text-destructive [overflow-wrap:anywhere]">{state.error}</p>
  return children
}

function ModelList({ names, query, selected, onSelect }) {
  const needle = query.trim().toLocaleLowerCase()
  const shown = names.filter((name) => needle === "" || name.toLocaleLowerCase().includes(needle))
  if (shown.length === 0) return <EmptyState icon={Search} title={SPEC_TEXT.noModels} />
  const renderRow = (name) => (
    <RowButton
      key={name}
      selected={name === selected}
      style={{ height: LIST_ROW_HEIGHT_PX }}
      onClick={() => onSelect(name)}
      className={cn("font-mono text-xs", ROW_INSET)}
    >
      <span dir="ltr" className="truncate">{name}</span>
    </RowButton>
  )
  return <VirtualList items={shown} rowHeight={LIST_ROW_HEIGHT_PX} renderRow={renderRow} className="h-full py-1" />
}

const BROWSER_TABS = [TAB_OPERATIONS, TAB_MODELS, TAB_LINT]
export const EDITOR_BROWSER_TABS = [TAB_OPERATIONS, TAB_MODELS]
const TAB_LABELS = { [TAB_OPERATIONS]: () => SPEC_TEXT.operations, [TAB_MODELS]: () => SPEC_TEXT.models, [TAB_LINT]: () => SPEC_TEXT.lint }

export function useSpecBrowser({ source, actions, initialTab = TAB_OPERATIONS, onReveal }) {
  const [tab, setTab] = useState(initialTab)
  const [hasOpenedLint, setHasOpenedLint] = useState(tab === TAB_LINT)
  const [query, setQuery] = useState("")
  const [operationKey, setOperationKey] = useState(null)
  const [modelName, setModelName] = useState(null)

  const changeTab = (value) => {
    setTab(value)
    if (value === TAB_LINT) setHasOpenedLint(true)
  }

  const openOperation = (key) => {
    setQuery("")
    setOperationKey(key)
    setTab(TAB_OPERATIONS)
  }

  const selectOperation = (operation) => {
    setOperationKey(operation.key)
    onReveal?.({ kind: "operation", method: operation.method, path: operation.path })
  }

  const selectModel = (name) => {
    setModelName(name)
    onReveal?.({ kind: "model", name })
  }

  const latestActions = useLatest(actions)
  const loadSummary = useCallback(() => latestActions.current.summary(source), [latestActions, source])
  const loadLint = useMemo(() => (hasOpenedLint ? () => latestActions.current.lint(source) : null), [latestActions, source, hasOpenedLint])
  const loadOperation = useMemo(() => (operationKey === null ? null : () => latestActions.current.operation(source, operationKey)), [latestActions, source, operationKey])
  const loadModel = useMemo(() => (modelName === null ? null : () => latestActions.current.schema(source, modelName)), [latestActions, source, modelName])
  const summary = useLoaded(loadSummary)
  const lint = useLoaded(loadLint)
  const detail = useLoaded(loadOperation)
  const model = useLoaded(loadModel)
  const rows = useMemo(() => (summary.value ? groupRows(summary.value, query) : []), [summary.value, query])

  return { actions, tab, changeTab, query, setQuery, operationKey, modelName, openOperation, selectOperation, selectModel, summary, lint, detail, model, rows }
}

export function SpecBrowserTabs({ browser, tabs = BROWSER_TABS, className }) {
  return (
    <Tabs value={browser.tab} onValueChange={browser.changeTab} className={className}>
      <TabsList label={SPEC_TEXT.viewerTitle}>
        {tabs.map((value) => <TabsTrigger key={value} value={value}>{TAB_LABELS[value]()}</TabsTrigger>)}
      </TabsList>
    </Tabs>
  )
}

export function SpecBrowserBody({ browser }) {
  const { actions, tab, query, setQuery, operationKey, modelName, summary, lint, detail, model, rows } = browser
  const isOperations = tab === TAB_OPERATIONS

  const renderRow = (row) => <OperationRow key={row.key} row={row} isActive={row.key === operationKey} onSelect={browser.selectOperation} />

  return (
    <Status state={summary} keepsStale>
      {summary.value && tab === TAB_LINT && (
        <Status state={lint}>
          {lint.value && <SpecLint report={lint.value} onOpenOperation={browser.openOperation} />}
        </Status>
      )}
      {summary.value && tab !== TAB_LINT && (
        <div className={SPLIT_PANES}>
          <ResizablePane pane={SPEC_PANE} edge={EDGE_END} className={cn(SPLIT_LIST, "max-sm:h-2/5")}>
            <SearchField value={query} onChange={setQuery} placeholder={isOperations ? SPEC_TEXT.searchOperations : SPEC_TEXT.searchModels} />
            <div className="min-h-0 flex-1">
              {isOperations ? (
                rows.length === 0
                  ? <EmptyState icon={Search} title={SPEC_TEXT.noOperations} />
                  : <VirtualList items={rows} rowHeight={LIST_ROW_HEIGHT_PX} renderRow={renderRow} className="h-full py-1" />
              ) : (
                <ModelList names={summary.value.schemas} query={query} selected={modelName} onSelect={browser.selectModel} />
              )}
            </div>
          </ResizablePane>
          <div className="min-w-0 flex-1 overflow-y-auto">
            {isOperations ? (
              <Status state={detail}>
                {detail.value
                  ? <OperationDetail detail={detail.value} onSend={() => actions.sendToTab(detail.value, summary.value.variables)} />
                  : <EmptyState icon={FileJson} title={SPEC_TEXT.pickOperation} />}
              </Status>
            ) : (
              <Status state={model}>
                {model.value
                  ? <div className="p-4"><SchemaTree node={model.value} /></div>
                  : <EmptyState icon={FileJson} title={SPEC_TEXT.pickModel} />}
              </Status>
            )}
          </div>
        </div>
      )}
    </Status>
  )
}
