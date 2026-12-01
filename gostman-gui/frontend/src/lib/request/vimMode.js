import { Prec } from '@codemirror/state'
import { EditorView, showPanel } from '@codemirror/view'
import { CodeMirror, Vim, getCM, vim } from '@replit/codemirror-vim'
import { activeShortcuts, matchesBinding } from '../shell/shortcuts'
import { hasModal, isInWindow } from '../shell/windowLayers'
import { CODE_EDITOR_TEXT } from './codeEditorText'
import { runEditorCommand } from './editorCommands'

const MODE_CHANGE = 'vim-mode-change'
const VISUAL_KINDS = { linewise: 'visualLine', blockwise: 'visualBlock' }

const modeName = ({ mode, subMode }) => (mode === 'visual' ? VISUAL_KINDS[subMode] ?? 'visual' : mode)

const isOutsideShortcuts = (target) => hasModal() || isInWindow(target)

const claimsKey = (event) => !isOutsideShortcuts(event.target) && activeShortcuts().some(({ binding }) => matchesBinding(binding, event))

const cancelsPendingCommand = (event, view) => event.key === 'Escape' && Boolean(getCM(view).state.vim?.status)

function handleKeydown(event, view) {
  if (cancelsPendingCommand(event, view)) event.stopPropagation()
  return claimsKey(event)
}

function modePanel(view) {
  const cm = getCM(view)
  const dom = document.createElement('div')
  dom.className = 'cm-vim-mode'
  dom.setAttribute('role', 'status')
  dom.setAttribute('aria-label', CODE_EDITOR_TEXT.vim.label)
  const show = (change) => {
    dom.textContent = CODE_EDITOR_TEXT.vim[modeName(change)]
    view.dom.dataset.vimMode = change.mode
  }
  show({ mode: 'normal' })
  cm.on(MODE_CHANGE, show)
  return {
    dom,
    destroy() {
      cm.off(MODE_CHANGE, show)
      delete view.dom.dataset.vimMode
    },
  }
}

const runFromEditor = (command) => (cm) => {
  if (!isOutsideShortcuts(cm.cm6.dom)) runEditorCommand(command)
}

CodeMirror.commands.save = runFromEditor('saveRequest')
Vim.defineEx('quit', 'q', runFromEditor('closeTab'))

export const vimExtension = [
  Prec.highest(EditorView.domEventHandlers({ keydown: handleKeydown })),
  Prec.high(vim()),
  showPanel.of(modePanel),
]
