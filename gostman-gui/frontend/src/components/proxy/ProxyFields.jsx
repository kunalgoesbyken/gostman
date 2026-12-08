import { useState } from "react"
import { Button } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { Field } from "../ui/field"
import { Input } from "../ui/input"
import { Select } from "../ui/select"
import { PROXY_CUSTOM, PROXY_NONE, PROXY_PAC } from "../../lib/auth/network"
import { PROXY_INHERIT, isProxySet, normalizeProxy, proxyChoices, withProxyMode } from "../../lib/proxy/proxy"
import { PROXY_TEXT as TEXT } from "../../lib/proxy/proxyText"
import { localizedText } from "../../lib/data/localized"
import { isHostedSite } from "../../lib/siteLinks"
import { useAppStore } from "../../store/appStore"
import { errorMessageOf } from "../../lib/response/responseError"
import { formatMs } from "../../lib/response/timeline"

const INPUT_CLASS = "font-mono"

function ProbeResult({ probe }) {
  const facts = [probe.reachMs > 0 && TEXT.reachable(formatMs(probe.reachMs)), probe.tunnelMs > 0 && TEXT.tunnel(formatMs(probe.tunnelMs))].filter(Boolean)
  return (
    <div role="status" className="flex flex-col gap-0.5 text-xs">
      <p className={probe.failed ? "text-destructive" : "text-foreground"}>{localizedText(probe.localized, probe.text)}</p>
      {!probe.failed && facts.length > 0 && <p className="font-mono text-muted-foreground">{facts.join(" · ")}</p>}
    </div>
  )
}

function ProxyTest({ proxy, target, onTest }) {
  const [address, setAddress] = useState(target)
  const [running, setRunning] = useState(false)
  const [probe, setProbe] = useState(null)

  const run = async () => {
    setRunning(true)
    try {
      setProbe(await onTest(proxy, address.trim()))
    } catch (error) {
      setProbe({ failed: true, text: errorMessageOf(error) || TEXT.testFailed })
    } finally {
      setRunning(false)
    }
  }

  return (
    <>
      <Field label={TEXT.testAddress}>
        <div className="flex min-w-0 items-center gap-2">
          <Input value={address} placeholder={TEXT.testAddressPlaceholder} spellCheck={false} onChange={(event) => setAddress(event.target.value)} dir="ltr" className={INPUT_CLASS} />
          <Button variant="outline" size="sm" disabled={running || address.trim() === ""} onClick={run}>{running ? TEXT.testing : TEXT.test}</Button>
        </div>
      </Field>
      {probe && <ProbeResult probe={probe} />}
    </>
  )
}

export function ProxyFields({ value, unsetLabel, target = "", onChange, onTest }) {
  const proxy = normalizeProxy(value)
  const isAddressed = proxy.mode === PROXY_CUSTOM || proxy.mode === PROXY_PAC
  const hosted = isHostedSite()
  const isRestricted = useAppStore((state) => state.isRestricted)

  return (
    <>
      <Field label={TEXT.label}>
        <Select value={proxy.mode} onChange={(event) => onChange(withProxyMode(proxy, event.target.value))}>
          {proxyChoices(unsetLabel).map((choice) => (
            <option key={choice.value} value={choice.value}>{choice.label}</option>
          ))}
        </Select>
      </Field>
      {isAddressed && (
        <Field label={proxy.mode === PROXY_PAC ? TEXT.pacAddress : TEXT.address}>
          <Input
            value={proxy.url}
            placeholder={proxy.mode === PROXY_PAC ? TEXT.pacPlaceholder : TEXT.addressPlaceholder}
            spellCheck={false}
            onChange={(event) => onChange(normalizeProxy({ ...proxy, url: event.target.value }))}
            dir="ltr"
            className={INPUT_CLASS}
          />
        </Field>
      )}
      {proxy.mode !== PROXY_INHERIT && proxy.mode !== PROXY_NONE && (
        <Field label={TEXT.bypass}>
          <Input
            value={proxy.bypass}
            placeholder={TEXT.bypassPlaceholder}
            spellCheck={false}
            onChange={(event) => onChange(normalizeProxy({ ...proxy, bypass: event.target.value }))}
            dir="ltr"
            className={INPUT_CLASS}
          />
        </Field>
      )}
      {proxy.mode === PROXY_CUSTOM && (
        <Checkbox checked={proxy.negotiate} onChange={(event) => onChange(normalizeProxy({ ...proxy, negotiate: event.target.checked }))} className="h-7 justify-start self-start">
          {TEXT.negotiate}
        </Checkbox>
      )}
      {isProxySet(proxy) && !hosted && onTest && <ProxyTest proxy={proxy} target={target} onTest={onTest} />}
      <p className="text-xs text-muted-foreground">{hosted ? TEXT.hostedNote : TEXT.scopeNote}</p>
      {isRestricted && isProxySet(proxy) && <p className="text-xs text-warning">{TEXT.restrictedNote}</p>}
    </>
  )
}
