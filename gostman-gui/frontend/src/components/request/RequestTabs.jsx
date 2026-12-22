import { memo, Suspense, useEffect, useMemo, useRef } from "react"
import { Bookmark, CornerLeftUp } from "lucide-react"
import { Button } from "../ui/button"
import { Panel, Toolbar } from "../ui/panel"
import { OverflowTabsList, TabCount, Tabs, TabsContent } from "../ui/tabs"
import { SkeletonLines } from "../ui/skeleton"
import { BodyPanel } from "./BodyPanel"
import { FeatureHint } from "../features/FeatureHint"
import { ErrorBoundary, SCOPE_PANEL } from "../shell/ErrorBoundary"
import { InheritedHeaders } from "./InheritedHeaders"
import { KeyValueEditor } from "./KeyValueEditor"
import { HEADER_SUGGESTIONS } from "../../lib/request/httpHeaders"
import { ParamsPanel } from "./ParamsPanel"
import { whenIdle } from "../../lib/idle"
import { useAiEnabled } from "../../lib/ai/session"
import { useIsBasicInterface } from "../../lib/appearance/preferences"
import { useRevealed } from "../../hooks/useRevealed"
import { TASK_DOCS } from "../../lib/ai/tasks"
import { BODY_FORM, BODY_MULTIPART, BODY_NONE } from "../../lib/request/body"
import { parseExtractors } from "../../lib/request/chaining"
import { parseExamples } from "../../lib/request/examples"
import { openNoteCount, parseNotes } from "../../lib/request/notes"
import { FOLDER_SETTINGS_TEXT as INHERIT_TEXT } from "../../lib/request/folderSettingsText"
import { GRAPHQL_METHOD } from "../../lib/request/request"
import { GRPC_PANEL, isBlankMessage } from "../../lib/grpc/grpc"
import { STREAM_IDLE, selectGrpcStream, useGrpcStreamStore } from "../../lib/grpc/grpcSessions"
import { AUTH_INHERIT, countInheritedHeaders, inheritedAuthLayer } from "../../lib/request/inheritance"
import { hasLostSecret } from "../../lib/auth/authSecrets"
import { MCP_PANEL } from "../../lib/mcp/mcp"
import { appDefaultDepth } from "../../lib/json/jsonDepth"
import { readParamRows } from "../../lib/request/queryString"
import {
  AUTH_PANEL, BODY_PANEL, COMMENTS_PANEL, EXTRACT_PANEL, FILES_PANEL, GRAPHQL_PANEL, HEADERS_PANEL, NOTES_PANEL, PARAMS_PANEL, SETTINGS_PANEL, TESTS_PANEL, VARS_PANEL,
  basicSections, hasAuthoredDetails, hasChangedSettings, hasProtocolPanel, leadSection, requestKind, requestSections, requestSettings, settingsHint,
} from "../../lib/request/requestSections"
import { REQUEST_TABS_TEXT as TEXT } from "../../lib/request/requestTabsText"
import { isActiveAssertion, parseAssertions } from "../../lib/scripting/assertions"
import { countSentRows, parseRows, serializeRows } from "../../lib/request/rows"
import { SOCKET_IDLE, SOCKET_OPEN, SOCKET_PANEL, isSocketAddress, selectSession, useSocketStore } from "../../lib/realtime/socketSessions"
import { TARGET_REQUEST, useCommentsStore, useOpenThreadCount, useThreadsOf } from "../../lib/comments/commentsSession"
import { useAppStore } from "../../store/appStore"

import { GraphQLFiles, countGraphQLFiles } from "../graphql/GraphQLFiles"
import { lazyNamed } from "../../lib/shell/lazyNamed"

const GraphQLPanel = lazyNamed(() => import("../graphql/GraphQLPanel"), "GraphQLPanel")
const GrpcPanel = lazyNamed(() => import("../grpc/GrpcPanel"), "GrpcPanel")
const McpPanel = lazyNamed(() => import("../mcp/McpPanel"), "McpPanel")
const WebSocketPanel = lazyNamed(() => import("../realtime/WebSocketPanel"), "WebSocketPanel")

const loadRequestPanels = () => import("./requestPanels")
const AuthPanel = lazyNamed(loadRequestPanels, "AuthPanel")
const VariablesPanel = lazyNamed(loadRequestPanels, "VariablesPanel")
const ExtractPanel = lazyNamed(loadRequestPanels, "ExtractPanel")
const TestsPanel = lazyNamed(loadRequestPanels, "TestsPanel")
const NotesPanel = lazyNamed(loadRequestPanels, "NotesPanel")
const CommentsPanel = lazyNamed(loadRequestPanels, "CommentsPanel")
const SettingsPanel = lazyNamed(loadRequestPanels, "SettingsPanel")

const ROW_BODY_TYPES = [BODY_FORM, BODY_MULTIPART]
const PANEL_CLASS = "h-full min-h-0"

function PanelFallback() {
  return <SkeletonLines label={TEXT.loading} />
}

function TabBadge({ value }) {
  if (!value) return null
  if (value === true) return <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-primary" />
  return <TabCount>{value}</TabCount>
}

const AUTHORIZATION_AUTH = ["basic", "bearer", "oauth2"]

function InheritedMark({ title, children }) {
  return (
    <span title={title} className="inline-flex items-center gap-0.5 font-mono text-3xs text-muted-foreground">
      <CornerLeftUp aria-hidden="true" className="h-3 w-3 rtl:-scale-x-100" />
      {children && <span aria-hidden="true">{children}</span>}
      <span className="sr-only">{title}</span>
    </span>
  )
}

function bodyBadge(body, bodyType) {
  if (bodyType === BODY_NONE) return false
  if (ROW_BODY_TYPES.includes(bodyType)) return countSentRows(parseRows(body))
  return body.trim() !== ""
}

const holdsGrpcCall = (request) => request.grpcMethod.trim() !== "" || !isBlankMessage(request.grpcMessage)

const filledSections = (flags) => new Set(Object.keys(flags).filter((section) => flags[section]))

function sectionItem(value, badge, mark) {
  const label = TEXT.labels[value]
  return {
    value,
    label,
    marked: Boolean(badge),
    detail: badge ? <TabBadge value={badge} /> : null,
    content: <>{label}<TabBadge value={badge} />{mark}</>,
  }
}

function useLeadOnKindChange(kind, setActivePanel) {
  const previousKind = useRef(null)
  useEffect(() => {
    const isMount = previousKind.current === null
    if (previousKind.current === kind) return
    previousKind.current = kind
    if (!isMount || hasProtocolPanel(kind)) setActivePanel(leadSection(kind))
  }, [kind, setActivePanel])
}

export const RequestTabs = memo(function RequestTabs({
  tabId,
  activeRequest,
  bodyDrafts,
  onUpdateRequest,
  onBodyDraftsChange,
  variables,
  response,
  extraction,
  tokenRequest,
  schema,
  grpcSchema,
  mcpCatalog,
  actions,
  EditorComponent,
}) {
  const activePanel = useAppStore((state) => state.requestPanel)
  const setActivePanel = useAppStore((state) => state.setRequestPanel)
  const isAiOn = useAiEnabled()
  const socketStatus = useSocketStore((state) => selectSession(tabId)(state).status)
  const grpcStreamStatus = useGrpcStreamStore((state) => selectGrpcStream(tabId)(state).status)
  const { url, queryParams, headers, body, bodyType, auth, options, method, extractors, assertions, examples, preScript, postScript, vars, notes } = activeRequest
  const authSource = useAppStore((state) => inheritedAuthLayer(state, activeRequest.folderId)?.name ?? null)
  const authSourceType = useAppStore((state) => inheritedAuthLayer(state, activeRequest.folderId)?.settings.auth.type ?? null)
  const hasLostSecretNote = useAppStore((state) => hasLostSecret(state.tabs.find((tab) => tab.id === tabId)))
  const isSocket = useMemo(() => isSocketAddress(url, variables), [url, variables])
  const kind = requestKind(activeRequest, isSocket)
  const isGraphQL = method === GRAPHQL_METHOD
  const isBasic = useIsBasicInterface()
  const revealed = useRevealed(activePanel)

  useLeadOnKindChange(kind, setActivePanel)
  useEffect(() => whenIdle(loadRequestPanels), [])

  const headerRows = useMemo(() => parseRows(headers), [headers])
  const inheritedHeaders = useAppStore((state) => countInheritedHeaders(state, activeRequest.folderId, headerRows))
  const variableRows = useMemo(() => parseRows(vars), [vars])
  const paramCount = useMemo(() => countSentRows(readParamRows(url, queryParams)), [url, queryParams])
  const graphqlFileCount = useMemo(() => (isGraphQL ? countGraphQLFiles(body, bodyType) : 0), [isGraphQL, body, bodyType])
  const bodyContent = useMemo(() => bodyBadge(body, bodyType), [body, bodyType])
  const extractorRules = useMemo(() => parseExtractors(extractors), [extractors])
  const extractorCount = useMemo(() => extractorRules.filter((extractor) => extractor.enabled).length, [extractorRules])
  const assertionRules = useMemo(() => parseAssertions(assertions), [assertions])
  const assertionCount = useMemo(() => assertionRules.filter(isActiveAssertion).length, [assertionRules])
  const exampleCount = useMemo(() => parseExamples(examples).length, [examples])
  const noteCount = useMemo(() => openNoteCount(notes), [notes])
  const hasNotes = useMemo(() => parseNotes(notes).length > 0, [notes])
  const commentActions = actions.storage?.comments
  const hasComments = useCommentsStore((state) => state.supported) && Boolean(commentActions)
  const isSaved = useAppStore((state) => state.requests.some((request) => request.id === activeRequest.id))
  const openThreads = useOpenThreadCount(TARGET_REQUEST, activeRequest.id)
  const hasThreads = useThreadsOf(TARGET_REQUEST, activeRequest.id).length > 0
  const hasScripts = preScript.trim() !== "" || postScript.trim() !== ""
  const hasCustomOptions = hasChangedSettings(options)
  const hasOwnAuth = auth.type !== "" && auth.type !== AUTH_INHERIT
  const usedPanels = new Set([
    ...revealed,
    ...filledSections({
      [VARS_PANEL]: variableRows.length > 0,
      [EXTRACT_PANEL]: extractorRules.length > 0,
      [TESTS_PANEL]: assertionRules.length > 0 || hasScripts,
      [NOTES_PANEL]: hasNotes,
      [COMMENTS_PANEL]: hasComments && hasThreads,
      [SETTINGS_PANEL]: hasCustomOptions || hasAuthoredDetails(activeRequest),
    }),
  ])

  const kindSections = requestSections(kind, filledSections({
    [PARAMS_PANEL]: paramCount > 0,
    [BODY_PANEL]: Boolean(bodyContent),
    [AUTH_PANEL]: hasOwnAuth,
    [GRAPHQL_PANEL]: activeRequest.graphqlQuery.trim() !== "",
    [FILES_PANEL]: graphqlFileCount > 0,
    [GRPC_PANEL]: holdsGrpcCall(activeRequest) || grpcStreamStatus !== STREAM_IDLE,
    [SOCKET_PANEL]: socketStatus !== SOCKET_IDLE,
    [EXTRACT_PANEL]: extractorCount > 0,
    [TESTS_PANEL]: assertionCount > 0 || hasScripts,
    [NOTES_PANEL]: hasNotes,
    [COMMENTS_PANEL]: hasComments,
  }))
  const sections = isBasic ? basicSections(kindSections, usedPanels) : kindSections
  const shownPanel = sections.includes(activePanel) ? activePanel : leadSection(kind)

  const badges = {
    [PARAMS_PANEL]: paramCount,
    [HEADERS_PANEL]: countSentRows(headerRows),
    [BODY_PANEL]: !isGraphQL && bodyContent,
    [FILES_PANEL]: graphqlFileCount,
    [AUTH_PANEL]: hasOwnAuth,
    [SOCKET_PANEL]: socketStatus === SOCKET_OPEN,
    [GRPC_PANEL]: grpcStreamStatus !== STREAM_IDLE,
    [VARS_PANEL]: countSentRows(variableRows),
    [EXTRACT_PANEL]: extractorCount,
    [TESTS_PANEL]: assertionCount || hasScripts,
    [NOTES_PANEL]: noteCount,
    [COMMENTS_PANEL]: openThreads,
    [SETTINGS_PANEL]: hasCustomOptions,
  }
  const marks = {
    [HEADERS_PANEL]: inheritedHeaders > 0 && <InheritedMark title={INHERIT_TEXT.inheritedHeaders(inheritedHeaders)}>{inheritedHeaders}</InheritedMark>,
    [AUTH_PANEL]: auth.type === AUTH_INHERIT && authSource && <InheritedMark title={INHERIT_TEXT.inheritsFrom(authSource)} />,
  }
  const items = sections.map((section) => sectionItem(section, badges[section], marks[section]))

  const handleGraphQLQueryChange = (graphqlQuery) => {
    onUpdateRequest(graphqlQuery.trim() === "" ? { graphqlQuery } : { graphqlQuery, method: GRAPHQL_METHOD })
  }

  return (
    <Tabs value={shownPanel} onValueChange={setActivePanel} className="flex min-h-0 flex-1 flex-col">
      <Toolbar>
        <OverflowTabsList label={TEXT.sections} items={items} moreLabel={TEXT.more} moreHint={TEXT.moreHint} />
        {(!isBasic || exampleCount > 0) && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={TEXT.examples}
            title={TEXT.examplesHint}
            onClick={actions.examples.open}
            className="ms-auto shrink-0 px-1.5"
          >
            <Bookmark />
            <TabBadge value={exampleCount} />
          </Button>
        )}
      </Toolbar>

      <FeatureHint panel={shownPanel} blurb={shownPanel === SETTINGS_PANEL ? settingsHint(kind) : undefined} />

      <div className="min-h-0 flex-1 overflow-hidden">
        <ErrorBoundary key={`${tabId}:${shownPanel}`} scope={SCOPE_PANEL}>
        <TabsContent value={PARAMS_PANEL} className={PANEL_CLASS}>
          <ParamsPanel key={tabId} url={url} queryParams={queryParams} onChange={onUpdateRequest} />
        </TabsContent>

        <TabsContent value={HEADERS_PANEL} className={PANEL_CLASS}>
          <Panel>
            <KeyValueEditor
              key={tabId}
              rows={headerRows}
              onChange={(rows) => onUpdateRequest({ headers: serializeRows(rows) })}
              keyLabel={TEXT.headerLabel}
              secrecy
              suggestions={HEADER_SUGGESTIONS}
            >
              <InheritedHeaders folderId={activeRequest.folderId} ownRows={headerRows} authSource={auth.type === AUTH_INHERIT && AUTHORIZATION_AUTH.includes(authSourceType) ? authSource : null} onOpenAuth={() => setActivePanel(AUTH_PANEL)} />
            </KeyValueEditor>
          </Panel>
        </TabsContent>

        <TabsContent value={BODY_PANEL} className={PANEL_CLASS}>
          <BodyPanel
            key={tabId}
            request={activeRequest}
            drafts={bodyDrafts}
            editorPath={`${tabId}/body`}
            replacedByGraphQL={isGraphQL}
            onUpdateRequest={onUpdateRequest}
            onDraftsChange={onBodyDraftsChange}
            EditorComponent={EditorComponent}
          />
        </TabsContent>

        <TabsContent value={FILES_PANEL} className={PANEL_CLASS}>
          <GraphQLFiles key={tabId} request={activeRequest} onUpdateRequest={onUpdateRequest} />
        </TabsContent>

        <TabsContent value={AUTH_PANEL} className={PANEL_CLASS}>
          <Suspense fallback={<PanelFallback />}>
            <AuthPanel
              key={tabId}
              auth={auth}
              tokenRequest={tokenRequest}
              actions={actions}
              inheritance={{ source: authSource, sourceType: authSourceType, noAuthValue: "", warnsUnused: true }}
              hasLostSecret={hasLostSecretNote}
              onChange={(next) => onUpdateRequest({ auth: next })}
            />
          </Suspense>
        </TabsContent>

        <TabsContent value={GRAPHQL_PANEL} className={PANEL_CLASS}>
          <Suspense fallback={<PanelFallback />}>
            <GraphQLPanel
              key={tabId}
              query={activeRequest.graphqlQuery}
              variables={activeRequest.graphqlVariables}
              environment={variables}
              schema={schema}
              method={method}
              onQueryChange={handleGraphQLQueryChange}
              onVariablesChange={(graphqlVariables) => onUpdateRequest({ graphqlVariables })}
              onUseGraphQL={() => onUpdateRequest({ method: GRAPHQL_METHOD })}
              onLoadSchema={actions.loadSchema}
            />
          </Suspense>
        </TabsContent>

        <TabsContent value={GRPC_PANEL} className={PANEL_CLASS}>
          <Suspense fallback={<PanelFallback />}>
            <GrpcPanel
              key={tabId}
              tabId={tabId}
              streams={actions.grpcStreams}
              request={activeRequest}
              schema={grpcSchema}
              editorPath={`${tabId}/grpc`}
              onUpdateRequest={onUpdateRequest}
              onProtosChange={actions.setGrpcProtos}
              onLoadSchema={actions.loadGrpcSchema}
              EditorComponent={EditorComponent}
            />
          </Suspense>
        </TabsContent>

        <TabsContent value={MCP_PANEL} className={PANEL_CLASS}>
          <Suspense fallback={<PanelFallback />}>
            <McpPanel
              key={tabId}
              tabId={tabId}
              request={activeRequest}
              catalog={mcpCatalog}
              editorPath={`${tabId}/mcp`}
              onUpdateRequest={onUpdateRequest}
              onLoadCatalog={actions.loadMcpCatalog}
              onAcceptTools={actions.acceptMcpTools}
              onSignIn={actions.signInToMcpServer}
              onCloseSignIn={actions.closeMcpSignIn}
              EditorComponent={EditorComponent}
            />
          </Suspense>
        </TabsContent>

        <TabsContent value={SOCKET_PANEL} className={PANEL_CLASS}>
          <Suspense fallback={<PanelFallback />}>
            <WebSocketPanel
              key={tabId}
              tabId={tabId}
              request={activeRequest}
              variables={variables}
              sockets={actions.sockets}
              onUpdateRequest={onUpdateRequest}
            />
          </Suspense>
        </TabsContent>

        <TabsContent value={VARS_PANEL} className={PANEL_CLASS}>
          <Suspense fallback={<PanelFallback />}>
            <Panel>
              <VariablesPanel key={tabId} rows={variableRows} onChange={(rows) => onUpdateRequest({ vars: serializeRows(rows) })} />
            </Panel>
          </Suspense>
        </TabsContent>

        <TabsContent value={EXTRACT_PANEL} className={PANEL_CLASS}>
          <Suspense fallback={<PanelFallback />}>
            <ExtractPanel
              key={tabId}
              extractors={extractors}
              response={response}
              extraction={extraction}
              onChange={(next) => onUpdateRequest({ extractors: next })}
              onRun={() => actions.runExtractors(tabId)}
            />
          </Suspense>
        </TabsContent>

        <TabsContent value={TESTS_PANEL} className={PANEL_CLASS}>
          <Suspense fallback={<PanelFallback />}>
            <TestsPanel
              key={tabId}
              request={activeRequest}
              editorPath={tabId}
              onUpdateRequest={onUpdateRequest}
              EditorComponent={EditorComponent}
              response={response}
              ai={isAiOn ? actions.ai : null}
            />
          </Suspense>
        </TabsContent>

        <TabsContent value={NOTES_PANEL} className={PANEL_CLASS}>
          <Suspense fallback={<PanelFallback />}>
            <NotesPanel key={tabId} notes={notes} onChange={(next) => onUpdateRequest({ notes: next })} />
          </Suspense>
        </TabsContent>

        {hasComments && (
          <TabsContent value={COMMENTS_PANEL} className={PANEL_CLASS}>
            <Suspense fallback={<PanelFallback />}>
              <CommentsPanel key={tabId} kind={TARGET_REQUEST} id={activeRequest.id} isSaved={isSaved} comments={commentActions} />
            </Suspense>
          </TabsContent>
        )}

        <TabsContent value={SETTINGS_PANEL} className={PANEL_CLASS}>
          <Suspense fallback={<PanelFallback />}>
            <SettingsPanel
              options={options}
              settings={requestSettings(kind, options)}
              address={activeRequest.url}
              description={activeRequest.description}
              tags={activeRequest.tags}
              defaultView={activeRequest.defaultView}
              jsonDepth={activeRequest.jsonDepth}
              defaultDepth={appDefaultDepth(activeRequest.method)}
              showsViews={!isSocket}
              onChange={(next) => onUpdateRequest({ options: next })}
              onDefaultViewChange={(defaultView) => onUpdateRequest({ defaultView })}
              onJsonDepthChange={(jsonDepth) => onUpdateRequest({ jsonDepth })}
              onDescriptionChange={(description) => onUpdateRequest({ description })}
              onTagsChange={(tags) => onUpdateRequest({ tags })}
              onDocument={isAiOn ? () => actions.ai.start(TASK_DOCS) : null}
              onTestProxy={actions.testProxy}
            />
          </Suspense>
        </TabsContent>
        </ErrorBoundary>
      </div>
    </Tabs>
  )
})
