import { Badge } from "../ui/badge"
import { PROXY_TEXT as TEXT } from "../../lib/proxy/proxyText"
import { localizedText } from "../../lib/data/localized"
import { isProxyNotable } from "../../lib/proxy/proxy"

export function ProxyMarker({ response }) {
  return <ProxyBadge proxy={response?.proxy} />
}

export function ProxyBadge({ proxy }) {
  if (!proxy?.via || !isProxyNotable(proxy)) return null
  return (
    <Badge variant="outline" title={localizedText(proxy.localized, proxy.text)} className="min-w-0 shrink">
      <span className="truncate font-mono">{TEXT.marker(proxy.via)}</span>
    </Badge>
  )
}

export function ProxySummary({ proxy }) {
  if (!isProxyNotable(proxy)) return null
  return (
    <section className="flex flex-col gap-1 border-b border-border px-3 py-2 text-2xs">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="font-medium text-foreground">{TEXT.timeline}</span>
        {proxy.auth && <span className="text-muted-foreground">{TEXT.signedIn(TEXT.authNames[proxy.auth])}</span>}
      </div>
      <p className={proxy.withheld ? "text-warning" : "text-muted-foreground"}>{localizedText(proxy.localized, proxy.text)}</p>
    </section>
  )
}
