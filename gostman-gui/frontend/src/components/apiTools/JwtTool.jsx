import { useEffect, useMemo, useState, useSyncExternalStore } from "react"
import { STATUS_EMPTY, STATUS_ERROR, STATUS_JWE, STATUS_JWS, parseToken } from "../../apiTools/jwtCodec"
import { DANGER, TIME_CLAIMS, claimNote, headerNote, isNumericDate, relativeText, tokenWarnings, utcText } from "../../apiTools/jwtClaims"
import { RESULT_INVALID, RESULT_NONE, RESULT_VALID, isSupported, usesSecret, verifySignature } from "../../apiTools/jwtVerify"
import { savedRequest } from "../../apiTools/requests"
import { useStateFor } from "../../hooks/useStateFor"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { CodeBlock, CopyButton, ErrorNote, Note, OpenInGostmanButton, TOOL_INPUT, TOOL_TEXTAREA, ToolPanel } from "./toolKit"

const CLOCK_REFRESH_MS = 30000
const SECRET_TEXT = "text"
const SECRET_BASE64 = "base64"
const BEARER = "bearer"

const VERDICT_BADGES = {
  [RESULT_VALID]: { variant: "success", label: "Signature valid" },
  [RESULT_INVALID]: { variant: "serverError", label: "Signature not valid" },
  [RESULT_NONE]: { variant: "clientError", label: "Unsigned token" },
  error: { variant: "clientError", label: "Cannot verify" },
}

const isUnsigned = (alg) => typeof alg === "string" && alg.toLowerCase() === "none"

const valueText = (value) => (typeof value === "string" ? value : JSON.stringify(value))

function clockStore() {
  let now = null
  return {
    subscribe(onTick) {
      now = Date.now()
      const timer = setInterval(() => {
        now = Date.now()
        onTick()
      }, CLOCK_REFRESH_MS)
      return () => clearInterval(timer)
    },
    read: () => now,
  }
}

const readServerClock = () => null

function useClock() {
  const store = useMemo(() => clockStore(), [])
  return useSyncExternalStore(store.subscribe, store.read, readServerClock)
}

function useVerification(parsed, keyText, secretMode) {
  const waitsForKey = parsed.status === STATUS_JWS && keyText.trim() === "" && isSupported(parsed.header.alg)
  const canVerify = parsed.status === STATUS_JWS && !waitsForKey
  const [result, setResult] = useStateFor([canVerify], null)
  useEffect(() => {
    if (!canVerify) return undefined
    let isStale = false
    verifySignature(parsed, { text: keyText, base64: secretMode === SECRET_BASE64 }).then((outcome) => {
      if (!isStale) setResult(outcome)
    })
    return () => {
      isStale = true
    }
  }, [parsed, keyText, secretMode, canVerify, setResult])
  return result
}

function TokenParts({ parts }) {
  return (
    <p aria-label="Token parts" className="break-all rounded-md border border-border/60 bg-background p-3 font-mono text-xs leading-relaxed">
      <span className="text-warning">{parts[0]}</span>
      <span className="text-muted-foreground">.</span>
      <span className="text-info">{parts[1]}</span>
      <span className="text-muted-foreground">.</span>
      <span className="text-success">{parts[2]}</span>
    </p>
  )
}

function FieldTable({ rows, label }) {
  return (
    <div className="overflow-x-auto rounded-md border border-border/60">
      <table className="w-full min-w-[32rem] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-border/60 bg-muted/40 text-muted-foreground">
            <th scope="col" className="w-1/5 px-3 py-2 font-medium">{label}</th>
            <th scope="col" className="w-2/5 px-3 py-2 font-medium">Value</th>
            <th scope="col" className="px-3 py-2 font-medium">What it means</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} className="border-b border-border/40 align-top last:border-b-0">
              <th scope="row" className="break-all px-3 py-2 font-mono font-medium">{row.name}</th>
              <td className="break-all px-3 py-2 font-mono">
                {row.value}
                {row.extra ? <span className="block font-sans text-muted-foreground">{row.extra}</span> : null}
              </td>
              <td className="px-3 py-2 text-muted-foreground">{row.meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function claimRows(claims, now) {
  return Object.entries(claims).map(([name, value]) => {
    const timed = TIME_CLAIMS.has(name) && isNumericDate(value)
    return {
      name,
      value: timed ? `${value}  (${utcText(value)})` : valueText(value),
      extra: timed && now !== null ? relativeText(name, value, now) : "",
      meaning: claimNote(name),
    }
  })
}

const headerRows = (header) => Object.entries(header).map(([name, value]) => ({ name, value: valueText(value), extra: "", meaning: headerNote(name) }))

function WarningList({ warnings }) {
  if (warnings.length === 0) return null
  return (
    <ul className="flex flex-col gap-2">
      {warnings.map((entry) => (
        <li key={entry.text} className="flex items-start gap-2 text-xs leading-relaxed">
          <Badge variant={entry.level === DANGER ? "serverError" : "clientError"} className="mt-0.5 w-16 justify-center">{entry.level === DANGER ? "Problem" : "Warning"}</Badge>
          <span className="min-w-0 break-words text-muted-foreground">{entry.text}</span>
        </li>
      ))}
    </ul>
  )
}

function VerifyPanel({ parsed, keyText, onKey, secretMode, onSecretMode, result }) {
  const unsigned = isUnsigned(parsed.header.alg)
  const secret = usesSecret(parsed.header.alg)
  const badge = result ? VERDICT_BADGES[result.status] || VERDICT_BADGES.error : null
  return (
    <ToolPanel title="Verify the signature">
      {unsigned ? (
        <Note>This token is unsigned (alg none), so there is no signature to verify.</Note>
      ) : (
        <>
          <label className="text-xs font-medium" htmlFor="jwt-key">{secret ? "Secret" : "Public key (PEM), JWK or JWKS"}</label>
          {secret ? (
            <input id="jwt-key" type="text" spellCheck={false} autoComplete="off" value={keyText} onChange={(event) => onKey(event.target.value)} className={TOOL_INPUT} placeholder="your signing secret" />
          ) : (
            <textarea id="jwt-key" spellCheck={false} value={keyText} onChange={(event) => onKey(event.target.value)} rows={7} className={TOOL_TEXTAREA} placeholder={"-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"} />
          )}
          {secret ? (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="How the secret is written">
              <Button variant="outline" size="sm" aria-pressed={secretMode === SECRET_TEXT} onClick={() => onSecretMode(SECRET_TEXT)}>UTF-8 text</Button>
              <Button variant="outline" size="sm" aria-pressed={secretMode === SECRET_BASE64} onClick={() => onSecretMode(SECRET_BASE64)}>Base64</Button>
            </div>
          ) : null}
        </>
      )}
      {result && !unsigned ? (
        <div className="flex flex-col gap-2" role="status">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={badge.variant}>{badge.label}</Badge>
            <span className="text-xs text-muted-foreground">{result.message}</span>
          </div>
          {(result.notes || []).map((line) => <Note key={line}>{line}</Note>)}
        </div>
      ) : (
        !unsigned && <Note>{keyText.trim() === "" ? "Enter the key to check the signature. Decoding works without one." : "Checking the signature in your browser."}</Note>
      )}
      <Note>The key type follows the token's alg, and a PEM or JWK pasted for an HS token is refused instead of being used as an HMAC secret. The key is used in your browser only and is never uploaded.</Note>
      <Note>A valid signature does not mean the token is still good. Your server must also check exp, nbf, iss and aud.</Note>
    </ToolPanel>
  )
}

function Decoded({ parsed, now }) {
  const warnings = useMemo(() => tokenWarnings(parsed, now), [parsed, now])
  return (
    <>
      <WarningList warnings={warnings} />
      <ToolPanel title="Header">
        <FieldTable label="Field" rows={headerRows(parsed.header)} />
      </ToolPanel>
      {parsed.claims ? (
        <ToolPanel title="Claims">
          <FieldTable label="Claim" rows={claimRows(parsed.claims, now)} />
        </ToolPanel>
      ) : null}
    </>
  )
}

function EncryptedNotice({ parsed }) {
  return (
    <ToolPanel title="Encrypted token (JWE)">
      <Note>This token has 5 parts, so it is an encrypted JWE. Its payload cannot be decoded without the decryption key. Only the header is readable, and it is shown here.</Note>
      <CodeBlock code={parsed.headerText} label="JWE header" />
    </ToolPanel>
  )
}

function JwsView({ parsed, now, keyText, onKey, secretMode, onSecretMode, result }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <ToolPanel title="Header" actions={<CopyButton text={parsed.headerText} label="Copy" />}>
          <CodeBlock code={parsed.headerText} label="Decoded header" />
        </ToolPanel>
        <ToolPanel title="Payload" actions={<CopyButton text={parsed.payloadText} label="Copy" />}>
          <CodeBlock code={parsed.payloadText} label="Decoded payload" />
        </ToolPanel>
      </div>
      <Decoded parsed={parsed} now={now} />
      <VerifyPanel parsed={parsed} keyText={keyText} onKey={onKey} secretMode={secretMode} onSecretMode={onSecretMode} result={result} />
    </div>
  )
}

export function JwtTool({ example = {} }) {
  const [text, setText] = useState(example.token || "")
  const [keyText, setKeyText] = useState(example.secret || "")
  const [secretMode, setSecretMode] = useState(SECRET_TEXT)
  const now = useClock()
  const parsed = useMemo(() => parseToken(text), [text])
  const result = useVerification(parsed, keyText, secretMode)

  const buildRequest = async () => ({ requests: [savedRequest({ method: "GET", url: "", auth: { type: BEARER, token: parsed.token } }, "Request with Bearer token")] })

  return (
    <div className="flex flex-col gap-4">
      <ToolPanel title="Encoded token" actions={<CopyButton text={parsed.token || ""} label="Copy token" />}>
        <label className="sr-only" htmlFor="jwt-input">JWT</label>
        <textarea id="jwt-input" value={text} onChange={(event) => setText(event.target.value)} rows={6} spellCheck={false} autoComplete="off" className={TOOL_TEXTAREA} placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." />
        {parsed.status === STATUS_ERROR ? <ErrorNote message={parsed.error} /> : null}
        {parsed.status === STATUS_JWS ? <TokenParts parts={parsed.parts} /> : null}
        {parsed.status === STATUS_EMPTY ? <Note>Paste a JWT to decode it. A leading Bearer and any spaces or line breaks are removed.</Note> : null}
        {(parsed.notes || []).map((line) => <Note key={line}>{line}</Note>)}
        <Note>Decoding and verification run in your browser. The token is never uploaded.</Note>
        <OpenInGostmanButton label="Open in Gostman" disabled={parsed.status !== STATUS_JWS && parsed.status !== STATUS_JWE} build={buildRequest} />
        <Note>Open in Gostman makes a GET request with this token as its Bearer value and an empty URL. The link carries the token in the part after #, which browsers do not send to a server, so keep the link private.</Note>
      </ToolPanel>
      {parsed.status === STATUS_JWE ? <EncryptedNotice parsed={parsed} /> : null}
      {parsed.status === STATUS_JWS ? <JwsView parsed={parsed} now={now} keyText={keyText} onKey={setKeyText} secretMode={secretMode} onSecretMode={setSecretMode} result={result} /> : null}
    </div>
  )
}
