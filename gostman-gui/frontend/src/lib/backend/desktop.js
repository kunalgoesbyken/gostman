import {
  OpenDataFolder,
  RestoreNewestBackup,
} from '../../../wailsjs/go/appdata/Backups'
import {
  SaveCookies,
  SaveHistory,
} from '../../../wailsjs/go/appdata/Sections'
import {
  CollectResponses,
  KeepResponse,
  KeptResponse,
  PruneResponses,
} from '../../../wailsjs/go/archive/Archive'
import {
  DeleteRequests,
  LoadData,
  ForgetSecrets,
  SaveCollectionSettings,
  ReadTrash,
  SaveEnvironments,
  SaveFlows,
  SaveSpecs,
  SaveFolders,
  SaveRequests,
  SaveScopes,
  ShareSiblingOrder,
  WriteTrash,
} from '../../../wailsjs/go/collection/Data'
import {
  AllowProcessVariables,
  ProcessEnvironment,
  ScriptModules,
} from '../../../wailsjs/go/collection/Trusted'
import {
  AttachmentSize,
  CloseWorkspace,
  ForgetWorkspace,
  OpenWorkspace,
  DiskChangedWhileAway,
  RelocateWorkspace,
  PickWorkspaceFolder,
  PinWorkspace,
  ReloadWorkspace,
  RenameWorkspace,
  RevealWorkspace,
  SaveCollectionToFolder,
  TakeNotice,
  TrustWorkspace,
  WorkspaceStatus,
} from '../../../wailsjs/go/collection/Workspaces'
import { ResetData } from '../../../wailsjs/go/erase/Erase'
import {
  PickFile,
  SaveFile,
} from '../../../wailsjs/go/files/Files'
import {
  FetchLink,
  RequestIdAt,
} from '../../../wailsjs/go/links/Links'
import {
  CollectionNetwork,
  TestProxy,
  SaveCollectionPassphrase,
  SaveSettings,
} from '../../../wailsjs/go/network/Settings'
import {
  DescribeGrpc,
  InvokeGrpc,
} from '../../../wailsjs/go/requests/Grpc'
import {
  DescribeMcp,
  DiscoverMcpAuthorization,
  InvokeMcp,
} from '../../../wailsjs/go/requests/Mcp'
import {
  Authorize,
  CancelAuthorization,
  FetchToken,
  DiscoverIssuer,
  StartDeviceAuthorization,
} from '../../../wailsjs/go/requests/OAuth'
import {
  CancelRequest,
  ExpandTexts,
  ParseCurl,
  PrepareRequest,
  SendRequest,
} from '../../../wailsjs/go/requests/Requests'
import {
  Import,
  LintSpec,
  DiffSpecs,
  OpenAPI,
  ScanSecrets,
} from '../../../wailsjs/go/specs/Specs'
import {
  InstalledFonts,
  SetUnsavedWork,
} from '../../../wailsjs/go/window/Controls'
import { EventsOn } from '../../../wailsjs/runtime/runtime'
import { SITE_URL } from '../siteLinks'
import { desktopAgents } from './desktopAgents'
import { desktopAi } from './desktopAi'
import { createDesktopBackups, desktopUpdates } from './desktopBackups'
import { desktopCapture } from './desktopCapture'
import { desktopComments } from './desktopComments'
import { desktopGit } from './desktopGit'
import { desktopLoadTest } from './desktopLoadTest'
import { desktopMonitors } from './desktopMonitors'
import { desktopMock } from './desktopMock'
import { desktopSecrets } from './desktopSecrets'
import { endDesktopGrpcStream, openDesktopGrpcStream, sendDesktopGrpcMessage } from './desktopGrpcStream'
import { openDesktopSocket } from './desktopSocket'
import { openDesktopStream, sendDesktopLive } from './desktopStream'
import { createLiveResponse } from './liveResponse'
import { withFetchedBody } from './desktopBody'
import { desktopWindowFrame } from './desktopWindowFrame'
import { allowDiskAttachments } from '../request/attachments'
import { toGrpcCall, toGrpcTarget } from '../grpc/grpc'
import { toMcpCall, toMcpTarget } from '../mcp/mcp'
import { withPreferredTimeout } from '../appearance/preferences'
import { normalizeRequest, toEngineRequest } from '../request/request'
import { WORKSPACE_TEXT } from '../storage/workspaceText'
import { failureResponse } from '../response/response'
import { NETWORK_ERROR, messageOf } from '../response/responseError'
import { createStorageGate } from './storageGate'
import { localRecords } from '../storage/storage'

const DISK_CHANGED_EVENT = 'workspace:changed'
const REACH_CHANGED_EVENT = 'workspace:reach'

async function saveRequests(requests) {
  const saved = await SaveRequests(requests)
  return saved.map(normalizeRequest)
}

async function saveRequest(request) {
  const [saved] = await saveRequests([request])
  return saved
}

const OAUTH_CALLBACK = { url: 'http://localhost:9876/callback', isFixed: false }

const answering = (run) => async (...args) => {
  try {
    return await run(...args)
  } catch (error) {
    return failureResponse(NETWORK_ERROR, messageOf(error))
  }
}

const send = answering(async (id, request, variables, cookies) => withFetchedBody(await SendRequest(id, toEngineRequest(withPreferredTimeout(request), variables, cookies))))

const sendLive = answering(async (id, request, variables, cookies, onProgress) => {
  const live = createLiveResponse(onProgress)
  return withFetchedBody(await sendDesktopLive(id, toEngineRequest(withPreferredTimeout(request), variables, cookies), live.apply))
})

const invokeGrpc = answering((id, request, variables) => InvokeGrpc(id, toGrpcCall(request, variables)))

const invokeMcp = answering((id, request, variables) => InvokeMcp(id, toMcpCall(request, variables)))

const storageGate = createStorageGate()

allowDiskAttachments({ pick: PickFile, measure: AttachmentSize })

const readProcessEnvironment = () => ProcessEnvironment().then((processEnv) => ({ processEnv }), (error) => ({ notice: messageOf(error) }))

const readNetworkFailure = () => CollectionNetwork().then((status) => ({ networkFailed: Boolean(status.globalError) }), () => ({}))

async function load() {
  await storageGate.settled()
  const [data, environment] = await Promise.all([LoadData(), readProcessEnvironment()])
  const network = await readNetworkFailure()
  return { ...data, ...environment, ...network, notice: environment.notice ?? '' }
}

export const desktopBackend = {
  send,
  sendLive,
  cancel: (id) => CancelRequest(id),
  prepare: (request, variables) => PrepareRequest(toEngineRequest(request, variables)),
  expand: (texts, variables) => ExpandTexts(texts, variables),
  parseCurl: (command) => ParseCurl(command),
  testProxy: (proxy, target, variables) => TestProxy(proxy, target, variables),
  openapi: (query) => OpenAPI(query),
  lint: (query) => LintSpec(query),
  diff: (query) => DiffSpecs(query),
  importer: (query) => Import(query),
  scan: (query) => ScanSecrets(query),
  fetchLink: (address) => FetchLink(address),
  openapiPageSize: 0,
  describeGrpc: (request, variables) => DescribeGrpc(toGrpcTarget(request, variables)),
  invokeGrpc,
  describeMcp: (request, variables) => DescribeMcp(toMcpTarget(request, variables)),
  discoverMcpAuthorization: (query) => DiscoverMcpAuthorization({ ...query, native: true }),
  runsLocalCommands: true,
  invokeMcp,
  openStream: openDesktopStream,
  streamCapSeconds: 0,
  load,
  saveRequest,
  saveRequests,
  deleteRequests: (ids) => DeleteRequests(ids),
  saveFolders: (folders) => SaveFolders(folders),
  saveFlows: (flows) => SaveFlows(flows),
  saveSpecs: (specs) => SaveSpecs(specs),
  saveHistory: (history) => SaveHistory(JSON.stringify(history)),
  saveEnvironments: (environments, activeId) => SaveEnvironments(environments, activeId),
  saveScopes: (globals, activeGlobalId, collectionVariables, collectionVariablesMeta) => SaveScopes(globals, activeGlobalId, collectionVariables, collectionVariablesMeta),
  saveCollectionSettings: (settings) => SaveCollectionSettings(settings),
  forgetSecrets: (secrets) => ForgetSecrets(secrets),
  recovery: { restoreNewest: () => RestoreNewestBackup(), openDataFolder: () => OpenDataFolder() },
  shareOrder: () => ShareSiblingOrder(),
  saveCookies: (cookies) => SaveCookies(JSON.stringify(cookies)),
  setUnsavedWork: (unsaved) => SetUnsavedWork(unsaved),
  tabDrafts: localRecords(window.localStorage),
  trash: { read: () => ReadTrash(), write: (text) => WriteTrash(text) },
  responses: {
    keep: (record, limits) => KeepResponse(record, limits),
    read: (id) => KeptResponse(id),
    collect: (limits) => CollectResponses(limits),
    prune: (kept, everything) => PruneResponses(kept, everything),
  },
  network: {
    saveSettings: (settings) => SaveSettings(settings),
    pickFile: (title) => PickFile(title),
    collection: () => CollectionNetwork(),
    saveCollectionPassphrase: (host, certFile, passphrase) => SaveCollectionPassphrase(host, certFile, passphrase),
  },
  ai: desktopAi,
  mock: desktopMock,
  secrets: desktopSecrets,
  capture: desktopCapture,
  agents: desktopAgents,
  loadTest: desktopLoadTest,
  monitors: desktopMonitors,
  processEnv: { read: () => ProcessEnvironment(), allow: (names) => AllowProcessVariables(names) },
  storage: {
    status: () => WorkspaceStatus(),
    takeNotice: () => TakeNotice(),
    pickFolder: () => PickWorkspaceFolder(WORKSPACE_TEXT.pickFolderTitle),
    openFolder: (path) => OpenWorkspace(path),
    saveToFolder: (path) => SaveCollectionToFolder(path),
    reload: () => ReloadWorkspace(),
    close: () => CloseWorkspace(),
    pin: (path, pinned) => PinWorkspace(path, pinned),
    rename: (path, name) => RenameWorkspace(path, name),
    forget: (path) => ForgetWorkspace(path),
    reveal: (path) => RevealWorkspace(path),
    trust: () => TrustWorkspace(),
    requestAt: (path) => RequestIdAt(path),
    scriptModules: () => ScriptModules(),
    change: storageGate.during,
    onDiskChange: (listener) => EventsOn(DISK_CHANGED_EVENT, listener),
    onReachChange: (listener) => EventsOn(REACH_CHANGED_EVENT, listener),
    relocate: (path) => RelocateWorkspace(path),
    diskChangedWhileAway: () => DiskChangedWhileAway(),
    git: desktopGit,
    comments: desktopComments,
  },
  backups: createDesktopBackups(storageGate),
  relay: null,
  updates: desktopUpdates,
  oauthCallback: OAUTH_CALLBACK,
  authorize: (config, variables) => Authorize(config, variables),
  cancelAuthorization: () => CancelAuthorization(),
  fetchToken: (exchange) => FetchToken(exchange),
  startDeviceAuthorization: (exchange) => StartDeviceAuthorization(exchange),
  discoverIssuer: (query) => DiscoverIssuer(query),
  reset: () => ResetData(),
  saveFile: (name, base64) => SaveFile(name, base64),
  listInstalledFonts: () => InstalledFonts(),
  windowFrame: desktopWindowFrame,
  webAppUrl: SITE_URL,
  openSocket: openDesktopSocket,
  proxiesSockets: true,
  openGrpcStream: openDesktopGrpcStream,
  sendGrpcMessage: sendDesktopGrpcMessage,
  endGrpcStream: endDesktopGrpcStream,
  unsentSocketHeaders: () => [],
}
