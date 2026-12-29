import { useMemo } from "react"
import { AiButton } from "../ai/AiButton"
import { AI_TEXT } from "../../lib/ai/aiText"
import { MarkdownField } from "../MarkdownField"
import { ConditionsFields } from "../conditions/ConditionsFields"
import { ProxyFields } from "../proxy/ProxyFields"
import { NoTimeoutToggle } from "./NoTimeoutToggle"
import { Checkbox } from "../ui/checkbox"
import { Field } from "../ui/field"
import { Input } from "../ui/input"
import { Select } from "../ui/select"
import { FORM_COLUMN, PanelBody } from "../ui/panel"
import { TagsInput } from "../ui/tagsInput"
import { SSE_SETTINGS_TEXT } from "../../lib/realtime/sseText"
import { BUILT_IN_TIMEOUT_SECONDS, usePreferences } from "../../lib/appearance/preferences"
import { optionsWithConditions } from "../../lib/conditions/conditions"
import { CONDITIONS_TEXT } from "../../lib/conditions/conditionsText"
import { optionsWithProxy } from "../../lib/proxy/proxy"
import { NO_TIMEOUT_MS, appliedTimeoutMs, timeoutFromText, waitsForever } from "../../lib/request/timeout"
import { REQUEST_SETTINGS_TEXT as TEXT } from "../../lib/request/requestSettingsText"
import { HTTP_VERSION_CHOICES, RPC_TRANSPORT_CHOICES } from "../../lib/request/requestTransports"
import { SETTING_CONDITIONS, SETTING_HTTP_VERSION, SETTING_PROXY, SETTING_REDIRECTS, SETTING_RPC_TRANSPORT, SETTING_SEND_COOKIES, SETTING_STORE_COOKIES, SETTING_STREAM, SETTING_TIMEOUT, SETTING_TLS } from "../../lib/request/requestSections"
import { collectTags } from "../../lib/request/tags"
import { DEPTH_SETTINGS, depthLabel, isDepthSetting } from "../../lib/json/jsonDepth"
import { VIEW_FULL, VIEW_VARIABLES } from "../../lib/request/requestView"
import { useAppStore } from "../../store/appStore"
import { wholeNumber } from "../../lib/wholeNumber"
import { SECOND_MS } from "../../lib/time"

function placeholderOf(timeoutMs, preferences) {
  if (waitsForever(timeoutMs)) return TEXT.noTimeout
  const inherited = appliedTimeoutMs(0, preferences)
  if (waitsForever(inherited)) return TEXT.noTimeoutDefault
  return TEXT.timeoutPlaceholder(inherited || BUILT_IN_TIMEOUT_SECONDS * SECOND_MS)
}

const CHECKBOX_CLASS = "h-7 justify-start self-start"

const SWITCHES = [
  { setting: SETTING_REDIRECTS, field: "noFollowRedirects", get label() { return TEXT.followRedirects }, inverted: true },
  { setting: SETTING_TLS, field: "insecureTLS", get label() { return TEXT.verifyTls }, inverted: true },
  { setting: SETTING_SEND_COOKIES, field: "skipCookies", get label() { return TEXT.sendCookies }, inverted: true },
  { setting: SETTING_STORE_COOKIES, field: "discardCookies", get label() { return TEXT.storeCookies }, inverted: true },
  { setting: SETTING_STREAM, field: "stream", get label() { return SSE_SETTINGS_TEXT.stream }, inverted: false },
]

export function SettingsPanel({ options, settings, address, description, tags, defaultView, jsonDepth, defaultDepth, showsViews, onChange, onDescriptionChange, onTagsChange, onDefaultViewChange, onJsonDepthChange, onDocument, onTestProxy }) {
  const update = (patch) => onChange({ ...options, ...patch })
  const requests = useAppStore((state) => state.requests)
  const folders = useAppStore((state) => state.folders)
  const preferences = usePreferences()
  const knownTags = useMemo(() => collectTags([...requests, ...folders]), [requests, folders])

  return (
    <PanelBody className="h-full">
      <div className={FORM_COLUMN}>
        {settings.has(SETTING_TIMEOUT) && (
          <>
            <Field label={TEXT.timeout}>
              <Input
                type="number"
                min={0}
                step={1000}
                value={options.timeoutMs > 0 ? options.timeoutMs : ""}
                disabled={waitsForever(options.timeoutMs)}
                placeholder={placeholderOf(options.timeoutMs, preferences)}
                onChange={(event) => update({ timeoutMs: timeoutFromText(event.target.value) })}
                dir="ltr"
                className="font-mono"
              />
            </Field>
            <NoTimeoutToggle checked={waitsForever(options.timeoutMs)} onChange={(isOn) => update({ timeoutMs: isOn ? NO_TIMEOUT_MS : 0 })} />
          </>
        )}
        {settings.has(SETTING_HTTP_VERSION) && (
          <Field label={TEXT.httpVersion}>
            <Select value={options.httpVersion || ""} onChange={(event) => update({ httpVersion: event.target.value })}>
              {HTTP_VERSION_CHOICES.map((choice) => (
                <option key={choice.value} value={choice.value}>{choice.label}</option>
              ))}
            </Select>
          </Field>
        )}
        {settings.has(SETTING_RPC_TRANSPORT) && (
          <Field label={TEXT.rpcTransport}>
            <Select value={options.rpcTransport || ""} onChange={(event) => update({ rpcTransport: event.target.value })}>
              {RPC_TRANSPORT_CHOICES.map((choice) => (
                <option key={choice.value} value={choice.value}>{choice.label}</option>
              ))}
            </Select>
          </Field>
        )}
        {settings.has(SETTING_PROXY) && (
          <ProxyFields value={options.proxy} unsetLabel={CONDITIONS_TEXT.inherit} target={address} onChange={(proxy) => onChange(optionsWithProxy(options, proxy))} onTest={onTestProxy} />
        )}
        {settings.has(SETTING_CONDITIONS) && (
          <ConditionsFields
            value={options.conditions}
            unsetLabel={CONDITIONS_TEXT.inherit}
            onChange={(conditions) => onChange(optionsWithConditions(options, conditions))}
          />
        )}
        {SWITCHES.filter(({ setting }) => settings.has(setting)).map(({ setting, field, label, inverted }) => (
          <Checkbox
            key={setting}
            checked={inverted ? !options[field] : Boolean(options[field])}
            onChange={(event) => update({ [field]: inverted ? !event.target.checked : event.target.checked })}
            className={CHECKBOX_CLASS}
          >
            {label}
          </Checkbox>
        ))}
        {options.stream && (
          <>
            <Checkbox
              checked={options.streamReconnect}
              onChange={(event) => update({ streamReconnect: event.target.checked })}
              className={CHECKBOX_CLASS}
            >
              {SSE_SETTINGS_TEXT.reconnect}
            </Checkbox>
            <Field label={SSE_SETTINGS_TEXT.maxEvents}>
              <Input
                type="number"
                min={0}
                value={options.streamMaxEvents || ""}
                placeholder={SSE_SETTINGS_TEXT.maxEventsPlaceholder}
                onChange={(event) => update({ streamMaxEvents: wholeNumber(event.target.value) })}
                dir="ltr"
                className="font-mono"
              />
            </Field>
            <Field label={SSE_SETTINGS_TEXT.maxSeconds}>
              <Input
                type="number"
                min={0}
                value={options.streamMaxSeconds || ""}
                placeholder={SSE_SETTINGS_TEXT.maxSecondsPlaceholder}
                onChange={(event) => update({ streamMaxSeconds: wholeNumber(event.target.value) })}
                dir="ltr"
                className="font-mono"
              />
            </Field>
          </>
        )}
        {showsViews && (
          <Field label={TEXT.opensIn}>
            <Select value={defaultView || VIEW_FULL} onChange={(event) => onDefaultViewChange(event.target.value === VIEW_FULL ? "" : event.target.value)}>
              <option value={VIEW_FULL}>{TEXT.opensInFull}</option>
              <option value={VIEW_VARIABLES}>{TEXT.opensInVariables}</option>
            </Select>
          </Field>
        )}
        {showsViews && (
          <Field label={TEXT.jsonDepth}>
            <Select value={isDepthSetting(jsonDepth) ? jsonDepth : ""} onChange={(event) => onJsonDepthChange(event.target.value)}>
              <option value="">{TEXT.jsonDepthDefault(defaultDepth)}</option>
              {DEPTH_SETTINGS.map((setting) => (
                <option key={setting} value={setting}>{depthLabel(setting)}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={TEXT.tags} grouped>
          <TagsInput
            value={tags}
            onChange={onTagsChange}
            label={TEXT.tags}
            placeholder={TEXT.tagsPlaceholder}
            suggestions={knownTags}
          />
        </Field>
        <Field label={TEXT.description} grouped>
          <MarkdownField
            value={description}
            onChange={onDescriptionChange}
            placeholder={TEXT.descriptionPlaceholder}
            rows={4}
            label={TEXT.description}
            className="font-sans"
          />
        </Field>
        {onDocument && <AiButton label={AI_TEXT.buttons.documentLabel} onClick={onDocument} className="self-start">{AI_TEXT.buttons.document}</AiButton>}
      </div>
    </PanelBody>
  )
}
