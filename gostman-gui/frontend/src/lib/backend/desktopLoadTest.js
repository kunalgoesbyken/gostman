import { RunLoadTest, StopLoadTest } from '../../../wailsjs/go/servers/LoadTest'
import { EventsOn } from '../../../wailsjs/runtime/runtime'
import { withPreferredTimeout } from '../appearance/preferences'
import { toEngineRequest } from '../request/request'

const PROGRESS_EVENT = 'loadtest:progress'

export const desktopLoadTest = {
  run: (request, variables, config) => RunLoadTest(toEngineRequest(withPreferredTimeout(request), variables), config),
  stop: () => StopLoadTest(),
  onProgress: (listener) => EventsOn(PROGRESS_EVENT, listener),
}
