import "./browserShim"
import { renderToString } from "react-dom/server"
import { useAppStore } from "../store/appStore"
import { LoadedWorkspace } from "../components/Workspace"
import { webBackend } from "../lib/backend/web"
import { INTERFACE_BASIC } from "../lib/appearance/interfaceModes"
import { updatePreferences, usePreferencesStore } from "../lib/appearance/preferences"

const stayOnPage = () => {}

webBackend.load().then((data) => {
  useAppStore.getState().hydrate(data)
  Object.assign(useAppStore.getInitialState(), useAppStore.getState())
  updatePreferences({ interfaceMode: INTERFACE_BASIC })
  Object.assign(usePreferencesStore.getInitialState(), usePreferencesStore.getState())
  const markup = renderToString(<LoadedWorkspace backend={webBackend} onBack={stayOnPage} />)
  process.stdout.write(markup, () => process.exit(0))
}, (error) => {
  process.stderr.write(String(error?.stack || error))
  process.exit(1)
})
