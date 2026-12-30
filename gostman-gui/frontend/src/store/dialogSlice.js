import { APP_VERSION } from '../lib/appVersion'
import { APP_STORE_TEXT } from '../lib/appStoreText'
import { DIALOG_TEXT } from '../lib/shell/dialogText'
import { writeSeenVersion } from '../lib/storage/storage'
import { ROOT_SETTINGS_ID } from '../lib/request/inheritance'
import { IMPORT_TAB } from '../lib/data/transferTabs'

const CLOSED_ALERT = { isOpen: false, title: '', message: '', confirmText: '', variant: 'default' }
const CLOSED_CONFIRM = { isOpen: false, title: '', message: '', confirmText: '', variant: 'default', onConfirm: null, onCancel: null, alternative: null }
const CLOSED_DEPENDENCY_GRAPH = { isOpen: false, folderId: '' }
const CLOSED_VARIABLE_PROMPT = { isOpen: false, names: [], defaults: {}, details: {}, isForRun: false, problemsOf: () => [], resolve: null }
const CLOSED_PROMPT = { isOpen: false, title: '', message: '', placeholder: '', defaultValue: '', confirmText: '', onConfirm: null }
const CLOSED_DELETE_DATA = { isOpen: false, onDelete: null }

const CLOSED_DIALOGS = {
  environmentDialogOpen: false,
  pendingVariable: '',
  variablePrompt: CLOSED_VARIABLE_PROMPT,
  workspaceMenuOpen: false,
  aboutOpen: false,
  exploreOpen: false,
  exploreFocus: '',
  exploreQuery: '',
  whatsNewOpen: false,
  codeDialogOpen: false,
  codeSnippets: null,
  sentCodeSnippets: null,
  importDialogOpen: false,
  commandPaletteOpen: false,
  shortcutsDialogOpen: false,
  preferencesDialogOpen: false,
  cookiesDialogOpen: false,
  scanDialogOpen: false,
  settingsDialogOpen: false,
  examplesDialogOpen: false,
  mockDialogOpen: false,
  specDialog: null,
  dependencyGraph: CLOSED_DEPENDENCY_GRAPH,
  folderSettings: null,
  alertDialog: CLOSED_ALERT,
  confirmDialog: CLOSED_CONFIRM,
  promptDialog: CLOSED_PROMPT,
  deleteDataDialog: CLOSED_DELETE_DATA,
}

export const createDialogSlice = (set, get, seenVersion) => ({
  ...CLOSED_DIALOGS,
  seenVersion,
  importDialogTab: IMPORT_TAB,
  importDialogFolderId: '',
  commandPaletteMode: 'commands',

  closeDialogs: () => {
    get().variablePrompt.resolve?.(null)
    set(CLOSED_DIALOGS)
  },

  setWorkspaceMenuOpen: (workspaceMenuOpen) => set({ workspaceMenuOpen, commandPaletteOpen: false }),
  openAbout: () => set({ aboutOpen: true, commandPaletteOpen: false }),
  closeAbout: () => set({ aboutOpen: false }),
  openExplore: (focusId = '', query = '') => set({ exploreOpen: true, exploreFocus: focusId, exploreQuery: query, commandPaletteOpen: false }),
  closeExplore: () => set({ exploreOpen: false, exploreFocus: '', exploreQuery: '' }),
  openWhatsNew: () => set({ whatsNewOpen: true, commandPaletteOpen: false }),
  closeWhatsNew: () => {
    writeSeenVersion(APP_VERSION)
    set({ whatsNewOpen: false, seenVersion: APP_VERSION })
  },
  openFolderSettings: (folderId = ROOT_SETTINGS_ID, tab) => set({ folderSettings: { folderId, tab } }),
  closeFolderSettings: () => set({ folderSettings: null }),
  openEnvironmentDialog: () => set({ environmentDialogOpen: true, pendingVariable: '' }),
  defineVariable: (name) => set({ environmentDialogOpen: true, pendingVariable: name }),
  closeEnvironmentDialog: () => set({ environmentDialogOpen: false, pendingVariable: '' }),
  askVariables: (names, defaults, details, isForRun, problemsOf) => new Promise((resolve) => set({
    variablePrompt: { isOpen: true, names, defaults, details, isForRun, problemsOf, resolve },
  })),
  answerVariables: (answers) => {
    get().variablePrompt.resolve?.(answers)
    set({ variablePrompt: CLOSED_VARIABLE_PROMPT })
  },
  openCodeDialog: (snippets, sentSnippets = null) => set({ codeDialogOpen: true, codeSnippets: snippets, sentCodeSnippets: sentSnippets }),
  closeCodeDialog: () => set({ codeDialogOpen: false, codeSnippets: null, sentCodeSnippets: null }),
  openImportDialog: (tab = IMPORT_TAB, folderId = '') => set({ importDialogOpen: true, importDialogTab: tab, importDialogFolderId: folderId }),
  closeImportDialog: () => set({ importDialogOpen: false }),
  openCommandPalette: (mode) => set({ commandPaletteOpen: true, commandPaletteMode: mode === 'requests' ? 'requests' : 'commands' }),
  closeCommandPalette: () => set({ commandPaletteOpen: false }),
  openShortcutsDialog: () => set({ shortcutsDialogOpen: true, commandPaletteOpen: false }),
  closeShortcutsDialog: () => set({ shortcutsDialogOpen: false }),
  openPreferencesDialog: () => set({ preferencesDialogOpen: true, commandPaletteOpen: false }),
  closePreferencesDialog: () => set({ preferencesDialogOpen: false }),
  openCookiesDialog: () => set({ cookiesDialogOpen: true }),
  closeCookiesDialog: () => set({ cookiesDialogOpen: false }),
  openScanDialog: () => set({ scanDialogOpen: true, commandPaletteOpen: false }),
  closeScanDialog: () => set({ scanDialogOpen: false }),
  openSettingsDialog: () => set({ settingsDialogOpen: true }),
  closeSettingsDialog: () => set({ settingsDialogOpen: false }),
  openExamplesDialog: () => set({ examplesDialogOpen: true }),
  closeExamplesDialog: () => set({ examplesDialogOpen: false }),
  openMockDialog: () => set({ mockDialogOpen: true }),
  closeMockDialog: () => set({ mockDialogOpen: false }),
  openSpecDialog: (specDialog) => set({ specDialog }),
  closeSpecDialog: () => set({ specDialog: null }),
  openDependencyGraph: (folderId = '') => set({ dependencyGraph: { isOpen: true, folderId }, commandPaletteOpen: false }),
  closeDependencyGraph: () => set({ dependencyGraph: CLOSED_DEPENDENCY_GRAPH }),

  showAlert: (title, message, confirmText = DIALOG_TEXT.ok, variant = 'default') => set({
    alertDialog: { isOpen: true, title, message, confirmText, variant },
  }),
  closeAlert: () => set({ alertDialog: CLOSED_ALERT }),
  showConfirm: (title, message, onConfirm, onCancel = null, variant = 'default', confirmText = '', alternative = null) => set({
    confirmDialog: {
      isOpen: true,
      title,
      message,
      confirmText: confirmText || (variant === 'destructive' ? APP_STORE_TEXT.delete : DIALOG_TEXT.ok),
      variant,
      onConfirm,
      onCancel,
      alternative,
    },
  }),
  closeConfirm: () => set({ confirmDialog: CLOSED_CONFIRM }),
  showPrompt: (title, message, defaultValue = '', placeholder = '', onConfirm, confirmText = DIALOG_TEXT.ok) => set({
    promptDialog: { ...CLOSED_PROMPT, isOpen: true, title, message, placeholder, defaultValue, onConfirm, confirmText },
  }),
  closePrompt: () => set({ promptDialog: CLOSED_PROMPT }),
  showDeleteData: (onDelete) => set({ deleteDataDialog: { isOpen: true, onDelete }, commandPaletteOpen: false }),
  closeDeleteData: () => set({ deleteDataDialog: CLOSED_DELETE_DATA }),
})

export const selectIsDialogOpen = (state) => (
  state.codeDialogOpen
  || state.importDialogOpen
  || state.commandPaletteOpen
  || state.workspaceMenuOpen
  || state.aboutOpen
  || state.exploreOpen
  || state.whatsNewOpen
  || state.shortcutsDialogOpen
  || state.preferencesDialogOpen
  || state.cookiesDialogOpen
  || state.scanDialogOpen
  || state.settingsDialogOpen
  || state.examplesDialogOpen
  || state.environmentDialogOpen
  || state.folderSettings !== null
  || state.variablePrompt.isOpen
  || state.specDialog !== null
  || state.dependencyGraph.isOpen
  || state.alertDialog.isOpen
  || state.confirmDialog.isOpen
  || state.promptDialog.isOpen
  || state.deleteDataDialog.isOpen
)
