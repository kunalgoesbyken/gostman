import { TakeOpenLinks, TakeOpenPaths } from '../../../wailsjs/go/links/Links'
import { EventsOn } from '../../../wailsjs/runtime/runtime'
import { receiveOpenAddress, receiveOpenLink } from '../data/openLink'
import { receiveOpenedPath } from '../storage/openedPaths'

const RECEIVED_EVENT = 'openlink:received'
const PATHS_EVENT = 'openpath:received'

const receive = (link) => (link.error ? receiveOpenLink({ error: link.error }) : receiveOpenAddress(link.url))

async function takePending() {
  const links = await TakeOpenLinks()
  if (links) links.forEach(receive)
}

async function takePendingPaths() {
  const items = await TakeOpenPaths()
  if (items) items.forEach(receiveOpenedPath)
}

export function watchDesktopLinks() {
  EventsOn(RECEIVED_EVENT, takePending)
  EventsOn(PATHS_EVENT, takePendingPaths)
  takePending()
  takePendingPaths()
}
