import english from '../../../../../locales/en/command.json'
import { messages } from '../i18n/core'
import { FOLDER_SETTINGS_TEXT } from '../request/folderSettingsText'
import { HISTORY_TEXT, SIDEBAR_TEXT } from '../tree/sidebarText'
import { REQUEST_BAR_TEXT } from '../request/requestBarText'
import { SHORTCUT_TEXT } from './shortcutText'
import { TAB_TEXT } from '../tree/treeText'

const text = messages('command', english, (t) => ({
  command: {
    sections: {
      get command() {
        return t('command.heading')
      },
      get history() {
        return SIDEBAR_TEXT.history
      },
    },
    get untitled() {
      return REQUEST_BAR_TEXT.untitled
    },
    get shortcuts() {
      return SHORTCUT_TEXT.title
    },
    get escapeKey() {
      return SHORTCUT_TEXT.keys.names.escape
    },
    commands: {
      newRequest: {
        get label() {
          return SIDEBAR_TEXT.newRequest
        },
      },
      generateCode: {
        get label() {
          return REQUEST_BAR_TEXT.codeHint
        },
      },
      closeOtherTabs: {
        get label() {
          return TAB_TEXT.closeOthers
        },
      },
      closeSavedTabs: {
        get label() {
          return TAB_TEXT.closeSaved
        },
      },
      saveAll: {
        get label() {
          return TAB_TEXT.saveAll
        },
      },
      toggleSidebar: {
        get label() {
          return SIDEBAR_TEXT.toggle
        },
      },
      shortcuts: {
        get label() {
          return SHORTCUT_TEXT.title
        },
      },
      newFolder: {
        get label() {
          return SIDEBAR_TEXT.newFolder
        },
      },
      collectionSettings: {
        get label() {
          return FOLDER_SETTINGS_TEXT.collectionTitle
        },
        get description() {
          return FOLDER_SETTINGS_TEXT.collectionDescription
        },
        get keywords() {
          return t('command.settingsKeywords')
        },
      },
      allCollectionsSettings: {
        get label() {
          return FOLDER_SETTINGS_TEXT.allCollectionsTitle
        },
        get description() {
          return FOLDER_SETTINGS_TEXT.allCollectionsDescription
        },
        get keywords() {
          return t('command.settingsKeywords')
        },
      },
      clearHistory: {
        get label() {
          return HISTORY_TEXT.clear
        },
      },
    },
  },
}))

export const COMMAND_TEXT = text.command
