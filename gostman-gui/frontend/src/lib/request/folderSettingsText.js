import english from '../../../../../locales/en/folderSettings.json'
import { messages } from '../i18n/core'

const AUTHORIZATION_HEADER = 'Authorization'

const text = messages('folderSettings', english, (t) => ({
  folderSettings: {
    notInherited: (name) => t('folderSettings.notInherited', { name }),
    inheritsSchemeFrom: (name, scheme) => t('folderSettings.inheritsSchemeFrom', { name, scheme }),
    authorizationHeader: AUTHORIZATION_HEADER,
    uploadedCopy: (count, date) => t('folderSettings.uploadedCopy', { count, date }),
    uploadLimit: (files, size) => t('folderSettings.uploadLimit', { files, size }),
  },
}))

export const FOLDER_SETTINGS_TEXT = text.folderSettings
