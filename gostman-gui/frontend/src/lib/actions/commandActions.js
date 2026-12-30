import {
  TASK_DOCS, TASK_EXPLAIN, TASK_MOCK, TASK_REQUEST, TASK_SCHEMA, TASK_SCRIPT, TASK_SEARCH, TASK_TESTS,
} from '../ai/tasks'
import { collectionSettingsTarget } from '../request/inheritance'
import { STEP_CHECK, STEP_EXPLORE, STEP_RUN, STEP_SAVE, STEP_SEND, STEP_VARIABLE } from '../features/onboarding'
import { forgetLastResponses } from '../response/lastResponses'
import { otherInterface } from '../appearance/interfaceModes'
import { getPreferences, updatePreferences } from '../appearance/preferences'
import { normalizeRequest } from '../request/request'
import { promptInstall } from '../pwa'
import { SAMPLE_REQUEST } from '../features/welcome'
import { EXAMPLE_VARIABLE_NAME } from '../variables/variableExample'
import { TESTS_PANEL } from '../request/requestSections'
import { ROW_REQUEST } from '../tree/collectionTree'
import { DATA_TEXT } from '../dataText'
import { forgetMonitors } from '../monitors/monitorSession'
import { markDataDeleted } from '../storage/storage'
import { EXPORT_TAB, SHARE_TAB } from '../data/transferTabs'

export function createCommandActions(ctx) {
  const { store, appStore, activeTab, attempt } = ctx

  const deleteAllData = attempt(DATA_TEXT.failed, async () => {
    store().suspendPersistence()
    await ctx.ai.forgetEverything()
    await ctx.backend.reset()
    forgetLastResponses()
    forgetMonitors()
    appStore.persist.clearStorage()
    markDataDeleted()
    window.location.reload()
  })

  const confirmDeleteAllData = () => store().showDeleteData(deleteAllData)

  const openExport = () => {
    store().closePreferencesDialog()
    store().openImportDialog(EXPORT_TAB)
  }

  const activeSavedSource = () => {
    const { id } = activeTab().request
    return id && store().requests.some((request) => request.id === id) ? { kind: ROW_REQUEST, id } : null
  }

  const sendSample = () => {
    store().openRequestTab(normalizeRequest(SAMPLE_REQUEST))
    return ctx.sending.send()
  }

  function saveLatestRequest() {
    const [latest] = store().requestHistory
    if (!activeTab().request.url && latest) ctx.history.openHistoryEntry(latest)
    return ctx.requests.save()
  }

  function openTests() {
    const { requests } = store()
    const isSaved = requests.some((request) => request.id === activeTab().request.id)
    if (!isSaved && requests.length > 0) store().openRequestTab(requests[requests.length - 1])
    store().setRequestPanel(TESTS_PANEL)
  }

  const onboardingSteps = {
    [STEP_SEND]: sendSample,
    [STEP_SAVE]: saveLatestRequest,
    [STEP_VARIABLE]: () => store().defineVariable(EXAMPLE_VARIABLE_NAME),
    [STEP_CHECK]: openTests,
    [STEP_RUN]: () => ctx.running.openRunner(),
    [STEP_EXPLORE]: () => {
      store().completeOnboardingStep(STEP_EXPLORE)
      store().openExplore()
    },
  }

  const commands = {
    newRequest: () => ctx.requests.openNewRequest(),
    saveRequest: ctx.requests.save,
    saveAll: ctx.saves.saveAll,
    sendRequest: ctx.sending.send,
    cancelRequest: ctx.sending.cancel,
    generateCode: ctx.sending.generateCode,
    compareResponses: () => store().compareResponses(store().activeTabId),
    duplicateRequest: () => ctx.requests.duplicateRequest(activeTab().request),
    closeTab: () => ctx.requests.closeTab(store().activeTabId),
    openRequest: (request) => store().openRequestTab(request),
    closeOtherTabs: () => ctx.tabActions.closeOthers(store().activeTabId),
    closeSavedTabs: ctx.tabActions.closeSaved,
    keepTab: ctx.tabActions.pinActive,
    copyRequest: () => {
      const source = activeSavedSource()
      if (source) ctx.tree.copyItem(source)
    },
    pasteRequest: () => ctx.tree.pasteItem(activeSavedSource()),
    openHistory: ctx.history.openHistoryEntry,
    reopenTab: () => store().reopenClosedTab(),
    toggleSidebar: () => store().toggleSidebar(),
    shortcuts: () => store().openShortcutsDialog(),
    findRequest: () => store().openCommandPalette('requests'),
    globalSearch: () => store().openGlobalSearch(),
    dependencyGraph: () => store().openDependencyGraph(),
    newFolder: () => ctx.folders.createFolder(),
    newSpec: () => ctx.specs.create(),
    collapseFolders: () => store().collapseFolders(),
    clearHistory: ctx.history.clearHistory,
    showWelcome: () => store().showWelcome(),
    switchInterface: () => updatePreferences({ interfaceMode: otherInterface(getPreferences().interfaceMode) }),
    about: () => store().openAbout(),
    installApp: promptInstall,
    switchEnvironment: (environmentId) => store().setActiveEnvironment(environmentId),
    workspaceSwitcher: () => ctx.storageActions?.openSwitcher(),
    openFolder: () => ctx.storageActions?.openFolder(),
    switchWorkspace: (path) => ctx.storageActions?.reopen(path),
    export: openExport,
    share: () => store().openImportDialog(SHARE_TAB),
    collectionSettings: () => store().openFolderSettings(collectionSettingsTarget(store(), activeTab().request.folderId)),
    allCollectionsSettings: () => store().openFolderSettings(),
    preferences: () => store().openPreferencesDialog(),
    lintSpec: ctx.openapi.lintLatest,
    diffSpecs: () => ctx.openapi.openDiff(),
    reset: confirmDeleteAllData,
    aiRequest: () => ctx.ai.start(TASK_REQUEST),
    aiTests: () => ctx.ai.start(TASK_TESTS),
    aiScript: () => ctx.ai.start(TASK_SCRIPT),
    aiExplain: () => ctx.ai.start(TASK_EXPLAIN),
    aiDocs: () => ctx.ai.start(TASK_DOCS),
    aiSearch: () => ctx.ai.start(TASK_SEARCH),
    aiSchema: () => ctx.ai.start(TASK_SCHEMA),
    recentlyDeleted: ctx.trash.open,
    aiMock: () => ctx.ai.start(TASK_MOCK),
    aiSettings: ctx.ai.openSettings,
    sendSample,
    commandPalette: () => store().openCommandPalette(),
    openFeature: (id) => ctx.features.open(id),
    explore: (query = '') => store().openExplore('', query),
    whatsNew: () => store().openWhatsNew(),
  }

  return { commands, onboardingSteps, openExport }
}
