import { useCallback, useEffect, useState } from "react"
import { FolderOpen, Plus, X } from "lucide-react"
import { Button, IconButton } from "../ui/button"
import { toolWindow } from "../../lib/shell/dialogWindows"
import { Dialog, DialogBody, DialogFooter } from "../ui/dialog"
import { ToolDialogHeader } from "../tools/ToolDialogHeader"
import { Field } from "../ui/field"
import { Input } from "../ui/input"
import { Textarea } from "../ui/textarea"
import { SectionLabel } from "../ui/panel"
import { Select } from "../ui/select"
import { DesktopOnly } from "../DesktopOnly"
import { ProxyAuthField } from "../proxy/ProxyAuthField"
import { BLANK_CERTIFICATE, IP_FAMILIES, PROXY_AUTH_NONE, PROXY_CUSTOM, PROXY_MODES, PROXY_NONE, PROXY_PAC, hasCollectionNetwork } from "../../lib/auth/network"
import { NETWORK_TEXT as TEXT } from "../../lib/auth/networkText"
import { messageOf } from "../../lib/response/responseError"

const CERTIFICATE_COLUMNS = "grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1.25fr)_minmax(0,1fr)_1.75rem] items-center gap-2"
const COLLECTION_COLUMNS = "grid grid-cols-[minmax(0,1fr)_minmax(0,2.5fr)_minmax(0,1fr)_auto] items-center gap-2"

const LINE_BREAK = "\n"

function PathField({ label, path, onPick, onClear }) {
  return (
    <div className="flex min-w-0 items-center gap-1">
      <Button variant="outline" size="sm" onClick={onPick} aria-label={TEXT.chooseLabel(label)}>
        <FolderOpen />
        {TEXT.choose}
      </Button>
      <span title={path} className={`min-w-0 flex-1 truncate font-mono text-xs ${path ? "text-foreground" : "text-muted-foreground"}`}>
        {path || TEXT.noFile}
      </span>
      {onClear && path && <IconButton label={TEXT.clearLabel(label)} icon={X} size="icon-xs" onClick={onClear} />}
    </div>
  )
}

function PassphraseField({ value, saved, onChange, onForget }) {
  return (
    <div className="flex min-w-0 items-center gap-1">
      <Input
        type="password"
        value={value}
        placeholder={saved ? TEXT.passphraseSaved : TEXT.passphraseNone}
        aria-label={TEXT.passphrase}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
      />
      {saved && onForget && <IconButton label={TEXT.forgetPassphrase} icon={X} size="icon-xs" onClick={onForget} />}
    </div>
  )
}

function CertificateRow({ certificate, onChange, onRemove, onPick }) {
  const pickInto = (field, title) => async () => {
    const path = await onPick(title)
    if (path) onChange({ ...certificate, [field]: path })
  }

  return (
    <div className={CERTIFICATE_COLUMNS}>
      <Input
        value={certificate.host}
        placeholder={TEXT.hostPlaceholder}
        aria-label={TEXT.hostLabel}
        spellCheck={false}
        onChange={(event) => onChange({ ...certificate, host: event.target.value })}
        dir="ltr"
        className="font-mono"
      />
      <PathField label={TEXT.certificateFile} path={certificate.certFile} onPick={pickInto("certFile", TEXT.chooseCertificate)} />
      <PathField
        label={TEXT.keyFile}
        path={certificate.keyFile}
        onPick={pickInto("keyFile", TEXT.chooseKey)}
        onClear={() => onChange({ ...certificate, keyFile: "" })}
      />
      <PassphraseField
        value={certificate.passphrase}
        saved={certificate.passphraseSaved}
        onChange={(passphrase) => onChange({ ...certificate, passphrase })}
        onForget={() => onChange({ ...certificate, passphrase: "", passphraseSaved: false })}
      />
      <IconButton label={TEXT.removeCertificate} icon={X} onClick={onRemove} />
    </div>
  )
}

function SettingsForm({ draft, onChange, onPick }) {
  const update = (patch) => onChange({ ...draft, ...patch })
  const setCertificates = (certificates) => update({ certificates })
  const pickCA = async () => {
    const caFile = await onPick(TEXT.chooseCA)
    if (caFile) update({ caFile })
  }

  return (
    <div className="flex flex-col gap-2">
      <SectionLabel>{TEXT.proxy}</SectionLabel>
      <Field label={TEXT.mode}>
        <Select value={draft.proxyMode} onChange={(event) => update({ proxyMode: event.target.value, proxyAuth: event.target.value === PROXY_CUSTOM ? draft.proxyAuth : PROXY_AUTH_NONE })}>
          {PROXY_MODES.map((mode) => (
            <option key={mode.value} value={mode.value}>{mode.label}</option>
          ))}
        </Select>
      </Field>
      {(draft.proxyMode === PROXY_CUSTOM || draft.proxyMode === PROXY_PAC) && (
        <Field label={draft.proxyMode === PROXY_PAC ? TEXT.pacAddress : TEXT.proxyAddress}>
          <Input
            value={draft.proxyUrl}
            placeholder={draft.proxyMode === PROXY_PAC ? TEXT.pacAddressPlaceholder : TEXT.proxyAddressPlaceholder}
            spellCheck={false}
            onChange={(event) => update({ proxyUrl: event.target.value })}
            dir="ltr"
            className="font-mono"
          />
        </Field>
      )}
      {draft.proxyMode === PROXY_CUSTOM && (
        <ProxyAuthField value={draft.proxyAuth} onChange={(proxyAuth) => update({ proxyAuth })} />
      )}
      {draft.proxyMode !== PROXY_NONE && (
        <Field label={TEXT.bypass}>
          <Input
            value={draft.proxyBypass}
            placeholder={TEXT.bypassPlaceholder}
            spellCheck={false}
            onChange={(event) => update({ proxyBypass: event.target.value })}
            dir="ltr"
            className="font-mono"
          />
        </Field>
      )}

      <SectionLabel className="pt-3">{TEXT.resolution}</SectionLabel>
      <Field label={TEXT.resolve}>
        <Textarea
          value={draft.resolve.join(LINE_BREAK)}
          rows={3}
          placeholder={TEXT.resolvePlaceholder}
          spellCheck={false}
          onChange={(event) => update({ resolve: event.target.value.split(LINE_BREAK) })}
          dir="ltr"
          className="font-mono"
        />
      </Field>
      <p className="text-xs text-muted-foreground">{TEXT.resolveNote}</p>
      <Field label={TEXT.ipFamily}>
        <Select value={draft.ipFamily} onChange={(event) => update({ ipFamily: event.target.value })}>
          {IP_FAMILIES.map((family) => (
            <option key={family.value} value={family.value}>{family.label}</option>
          ))}
        </Select>
      </Field>

      <SectionLabel className="pt-3">{TEXT.certificates}</SectionLabel>
      <Field label={TEXT.caCertificate}>
        <PathField label={TEXT.caCertificate} path={draft.caFile} onPick={pickCA} onClear={() => update({ caFile: "" })} />
      </Field>

      {draft.certificates.length > 0 && (
        <div className="overflow-x-auto">
          <div className="flex min-w-[40rem] flex-col gap-2">
            <div className={`${CERTIFICATE_COLUMNS} pt-2`}>
              <SectionLabel title={TEXT.certificateHost} className="truncate">{TEXT.certificateHost}</SectionLabel>
              <SectionLabel title={TEXT.certificate} className="truncate">{TEXT.certificate}</SectionLabel>
              <SectionLabel title={TEXT.privateKey} className="truncate">{TEXT.privateKey}</SectionLabel>
              <SectionLabel title={TEXT.passphrase} className="truncate">{TEXT.passphrase}</SectionLabel>
              <span />
            </div>
            {draft.certificates.map((certificate, index) => (
              <CertificateRow
                key={index}
                certificate={certificate}
                onPick={onPick}
                onChange={(next) => setCertificates(draft.certificates.map((existing, at) => (at === index ? next : existing)))}
                onRemove={() => setCertificates(draft.certificates.filter((_, at) => at !== index))}
              />
            ))}
          </div>
        </div>
      )}
      <Button variant="outline" size="sm" className="self-start" onClick={() => setCertificates([...draft.certificates, BLANK_CERTIFICATE])}>
        <Plus />
        {TEXT.addCertificate}
      </Button>
      <p className="text-xs text-muted-foreground">{TEXT.certificatesNote}</p>
    </div>
  )
}

function CollectionCertificate({ certificate, onSave }) {
  const [passphrase, setPassphrase] = useState("")
  const save = async (value) => {
    if (await onSave(certificate.host, certificate.certFile, value)) setPassphrase("")
  }

  return (
    <div className={COLLECTION_COLUMNS}>
      <span className="truncate font-mono text-xs">{certificate.host}</span>
      <span title={certificate.certFile} className="truncate font-mono text-xs text-muted-foreground">{certificate.certFile}</span>
      <PassphraseField value={passphrase} saved={certificate.passphraseSaved} onChange={setPassphrase} onForget={() => save("")} />
      <Button variant="outline" size="sm" disabled={passphrase === ""} onClick={() => save(passphrase)}>{TEXT.savePassphrase}</Button>
    </div>
  )
}

function collectionState(status) {
  if (status.error) return { text: status.error, className: "text-destructive" }
  if (status.restricted) return { text: TEXT.collectionRestricted, className: "text-muted-foreground" }
  return { text: TEXT.collectionActive, className: "text-muted-foreground" }
}

function useNetworkStatus(actions) {
  const [status, setStatus] = useState(null)
  const [failure, setFailure] = useState("")
  const reload = useCallback(() => actions.collectionNetwork().then(setStatus, (error) => setFailure(messageOf(error))), [actions])
  useEffect(() => {
    reload()
  }, [reload])
  return { status, failure, setFailure, reload }
}

function GlobalFailure({ detail }) {
  if (!detail) return null
  return <p role="alert" className="pb-3 text-xs text-destructive">{TEXT.globalFailed(detail)}</p>
}

function CollectionSection({ actions, network }) {
  const { status, failure, setFailure, reload } = network
  if (!hasCollectionNetwork(status) && !failure) return null
  const savePassphrase = async (host, certFile, passphrase) => {
    setFailure("")
    try {
      await actions.saveCollectionPassphrase(host, certFile, passphrase)
      await reload()
      return true
    } catch (error) {
      setFailure(messageOf(error))
      return false
    }
  }
  const state = status ? collectionState(status) : { text: "", className: "" }
  const rows = status ? [[TEXT.collectionProxy, status.proxy], [TEXT.collectionBypass, status.noProxy], [TEXT.collectionCA, status.ca], [TEXT.collectionResolve, status.resolve?.join(", ")], [TEXT.collectionIpFamily, status.ipVersion]].filter(([, value]) => value) : []

  return (
    <div className="flex flex-col gap-2 pt-3">
      <SectionLabel>{TEXT.collection}</SectionLabel>
      <p role={status?.error || failure ? "alert" : undefined} className={`text-xs ${failure ? "text-destructive" : state.className}`}>{failure || state.text}</p>
      {rows.map(([label, value]) => (
        <Field key={label} label={label}>
          <span className="truncate font-mono text-xs">{value}</span>
        </Field>
      ))}
      {status?.certificates?.map((certificate) => (
        <CollectionCertificate key={`${certificate.host}\n${certificate.certFile}`} certificate={certificate} onSave={savePassphrase} />
      ))}
    </div>
  )
}

function NetworkSettings({ draft, onChange, actions }) {
  const network = useNetworkStatus(actions)
  return (
    <>
      <GlobalFailure detail={network.status?.globalError} />
      <SettingsForm draft={draft} onChange={onChange} onPick={actions.pickFile} />
      <CollectionSection actions={actions} network={network} />
    </>
  )
}

const NETWORK_WINDOW = toolWindow("network")

export function NetworkDialog({ settings, actions, onClose }) {
  const [draft, setDraft] = useState(settings)
  const [failure, setFailure] = useState("")

  const edit = (next) => {
    setDraft(next)
    setFailure("")
  }

  const save = async () => {
    try {
      await actions.saveSettings(draft)
      onClose()
    } catch (error) {
      setFailure(messageOf(error))
    }
  }

  return (
    <Dialog label={TEXT.title} size={actions.canConfigureNetwork ? "lg" : "sm"} floating={actions.canConfigureNetwork ? NETWORK_WINDOW : undefined} onClose={onClose}>
      <ToolDialogHeader featureId="network" onClose={onClose}>
      </ToolDialogHeader>
      {actions.canConfigureNetwork ? (
        <DialogBody>
          <NetworkSettings draft={draft} onChange={edit} actions={actions} />
        </DialogBody>
      ) : (
        <DesktopOnly title={TEXT.webNoticeTitle} description={TEXT.webNotice} />
      )}
      {actions.canConfigureNetwork && (
        <DialogFooter>
          {failure && <p role="alert" className="me-auto min-w-0 self-center text-xs text-destructive">{failure}</p>}
          <Button variant="outline" onClick={onClose}>{TEXT.cancel}</Button>
          <Button onClick={save}>{TEXT.save}</Button>
        </DialogFooter>
      )}
    </Dialog>
  )
}
