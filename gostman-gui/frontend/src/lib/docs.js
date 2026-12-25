import DOCS_LIMITS from '../../../../cmd/gostman/docs_limits.json'
import { base64ByteLength } from './base64'
import { BODY_BINARY, BODY_FORM, BODY_JSON, BODY_MULTIPART, BODY_NONE } from './request/body'
import { buildCollectionTree, foldersIn, requestsIn, ROOT_ID } from './tree/collectionTree'
import { asArray, isPlainObject, lookup, pluralize, stringOr } from './dataUtils'
import { isBinaryExample, parseExamples } from './request/examples'
import { parseProtoFiles } from './grpc/grpc'
import { AUTH_API_KEY, AUTH_BASIC, AUTH_BEARER, AUTH_OAUTH2 } from './request/request'
import { usableLinks } from './request/links'
import {
  PROTOCOL_GRAPHQL, PROTOCOL_GRPC, PROTOCOL_HTTP, PROTOCOL_SOCKET,
  curlExample, fieldValue, fileNameOf, protocolOf, readRequest, sentFields, sentHeaders, sentParams,
  variablesUsed,
} from './docs/describe'
import { formatJSON } from './docs/json'
import { createAnchors, html, shorten, toSource, trusted } from './docs/markup'
import { CONTENT_POLICY, SCRIPT, STYLE } from './docs/page'
import { playgroundPanel } from './docs/playground'
import { PLAYGROUND_POLICY, PLAYGROUND_SCRIPT, PLAYGROUND_STYLE } from './docs/playgroundPage'
import { REDACTED, maskJsonText, maskUrl } from './docs/redaction'
import { markdownToHtml } from './markdown'
import { stripJsonComments } from './json/jsonc'
import { FAMILY_CLIENT_ERROR, FAMILY_REDIRECT, FAMILY_SERVER_ERROR, FAMILY_SUCCESS, statusFamily } from './request/httpStatus'
import { plainBytes } from './byteUnits'

const DEFAULT_TITLE = 'API documentation'
const ROOT_HEADING = 'General'
const UNTITLED_FOLDER = 'Folder'
const CODE_LIMIT = 20000
const CONTENT_ID = 'content'
const FILTER_ID = 'filter'
const VARIABLES_ID = 'variables'
const RESERVED_IDS = [CONTENT_ID, FILTER_ID, VARIABLES_ID]
const PATH_SEPARATOR = ' / '
const IN_QUERY = 'query'
const SUCCESS_CLASS = 'is-success'
const REDIRECT_CLASS = 'is-redirect'
const FAILURE_CLASS = 'is-failure'
const PLAIN_CLASS = 'is-plain'
const COLLECTION_HEADING_OFFSET = 1
const FOLDER_HEADING_OFFSET = 2
const REQUEST_HEADING_OFFSET = 3

const METHOD_CLASSES = {
  GET: 'is-get',
  HEAD: 'is-get',
  OPTIONS: 'is-get',
  QUERY: 'is-get',
  POST: 'is-post',
  PUT: 'is-put',
  PATCH: 'is-patch',
  DELETE: 'is-delete',
}

const PROTOCOL_BADGES = {
  [PROTOCOL_GRAPHQL]: { label: 'GQL', className: 'is-graphql' },
  [PROTOCOL_GRPC]: { label: 'GRPC', className: 'is-grpc' },
  [PROTOCOL_SOCKET]: { label: 'WS', className: PLAIN_CLASS },
}

const AUTH_LABELS = {
  [AUTH_BASIC]: 'Basic',
  [AUTH_BEARER]: 'Bearer token',
  [AUTH_API_KEY]: 'API key',
  [AUTH_OAUTH2]: 'OAuth 2.0',
}

const GRANT_LABELS = {
  client_credentials: 'Client credentials',
  password: 'Password',
  authorization_code: 'Authorization code',
  implicit: 'Implicit',
}

const isFolder = (value) => isPlainObject(value) && typeof value.id === 'string' && value.id !== ''

const readFolder = (raw) => ({
  id: raw.id,
  name: stringOr(raw.name).trim() || UNTITLED_FOLDER,
  parentId: stringOr(raw.parentId),
  description: stringOr(raw.description).trim(),
})

function badgeOf(request, protocol) {
  return lookup(PROTOCOL_BADGES, protocol) || { label: request.method, className: lookup(METHOD_CLASSES, request.method) || PLAIN_CLASS }
}

function describeEntry(request, anchorFor) {
  const protocol = protocolOf(request)
  const badge = badgeOf(request, protocol)
  return {
    request,
    protocol,
    badge,
    anchor: anchorFor(request.name, 'request'),
    search: `${badge.label} ${request.name} ${maskUrl(request.url)}`.toLowerCase(),
  }
}

const hasContent = (group) => group.entries.length > 0 || group.groups.length > 0

function describeGroup(tree, folder, ancestors, anchorFor) {
  const path = [...ancestors, folder.name]
  const anchor = anchorFor(path.join(' '), 'folder')
  const entries = requestsIn(tree, folder.id).map((request) => describeEntry(request, anchorFor))
  const groups = describeGroups(tree, folder.id, path, anchorFor)
  return { anchor, name: folder.name, heading: path.join(PATH_SEPARATOR), description: folder.description, entries, groups }
}

function describeGroups(tree, parentId, ancestors, anchorFor) {
  return foldersIn(tree, parentId)
    .map((folder) => describeGroup(tree, folder, ancestors, anchorFor))
    .filter(hasContent)
}

function describeCollection(collection) {
  const requests = usableLinks(asArray(collection?.requests).filter(isPlainObject)).map(readRequest)
  const folders = asArray(collection?.folders).filter(isFolder).map(readFolder)
  const tree = buildCollectionTree(folders, requests)
  const anchorFor = createAnchors(RESERVED_IDS)
  const root = {
    anchor: anchorFor(ROOT_HEADING, 'folder'),
    heading: ROOT_HEADING,
    entries: requestsIn(tree, ROOT_ID).map((request) => describeEntry(request, anchorFor)),
  }
  const description = stringOr(collection?.settings?.description).trim()
  return { requests, description, root, groups: describeGroups(tree, ROOT_ID, [], anchorFor) }
}

const flattenGroups = (groups) => groups.flatMap((group) => [group, ...flattenGroups(group.groups)])

const badge = ({ label, className }, kind) => html`<span class="${kind} ${className}">${label}</span>`

const anchorLink = (anchor, name) => html`<a class="anchor" href="#${anchor}" aria-label="Link to ${name}">#</a>`

function codeBlock(text) {
  const shown = shorten(text, CODE_LIMIT)
  const note = shown.length < text.length
    ? html`<p class="note">Showing the first ${shown.length} of ${text.length} characters.</p>`
    : ''
  return html`<div class="code"><pre dir="ltr"><code>${shown}</code></pre></div>${note}`
}

const formatted = (text) => (text.length > CODE_LIMIT ? text : formatJSON(text))

function codeSection(title, text) {
  return text.trim() === '' ? '' : html`<h4>${title}</h4>${codeBlock(text)}`
}

const pairRow = ({ key, value }) => html`<tr><td class="value">${key}</td><td class="value">${value}</td></tr>`

function pairTable(rows) {
  return html`<table><thead><tr><th scope="col">Name</th><th scope="col">Value</th></tr></thead><tbody>${rows.map(pairRow)}</tbody></table>`
}

function pairSection(title, rows) {
  return rows.length === 0 ? '' : html`<h4>${title}</h4>${pairTable(rows)}`
}

const term = (label, value) => (value ? html`<dt>${label}</dt><dd>${value}</dd>` : '')

const AUTH_DETAILS = {
  [AUTH_API_KEY]: (auth) => term('Sent as', html`${auth.in === IN_QUERY ? 'Query parameter' : 'Header'} <code>${stringOr(auth.key)}</code>`),
  [AUTH_OAUTH2]: ({ oauth2 }) => [
    term('Grant', lookup(GRANT_LABELS, oauth2.grant) || stringOr(oauth2.grant)),
    term('Token URL', stringOr(oauth2.tokenUrl) && html`<code>${stringOr(oauth2.tokenUrl)}</code>`),
    term('Authorization URL', stringOr(oauth2.authUrl) && html`<code>${stringOr(oauth2.authUrl)}</code>`),
    term('Scope', stringOr(oauth2.scope) && html`<code>${stringOr(oauth2.scope)}</code>`),
  ],
}

function authSection({ auth }) {
  const label = lookup(AUTH_LABELS, auth.type)
  if (!label) return ''
  const details = lookup(AUTH_DETAILS, auth.type)
  return html`<h4>Authorization</h4><dl>${term('Type', label)}${details ? details(auth) : ''}</dl>`
}

const fieldRow = (row) => ({ key: row.key, value: fieldValue(row) })

const BODY_SECTIONS = {
  [BODY_NONE]: () => '',
  [BODY_FORM]: (request) => pairSection('Form fields', sentFields(request).map(fieldRow)),
  [BODY_MULTIPART]: (request) => pairSection('Multipart fields', sentFields(request).map(fieldRow)),
  [BODY_BINARY]: (request) => (fileNameOf(request) ? html`<h4>Body</h4><p>File <code>${fileNameOf(request)}</code></p>` : ''),
  [BODY_JSON]: (request) => codeSection('Body', formatted(maskJsonText(stripJsonComments(request.body)))),
}

function bodySection(request) {
  const build = lookup(BODY_SECTIONS, request.bodyType)
  return build ? build(request) : codeSection('Body', request.body)
}

const paramsSection = (request) => pairSection('Query parameters', sentParams(request))

const headersSection = (request) => pairSection('Headers', sentHeaders(request))

const curlSection = (request) => codeSection('Example request', curlExample(request))

const graphqlSection = (request) => [
  codeSection('Query', request.graphqlQuery),
  codeSection('Variables', formatted(request.graphqlVariables.trim() === '{}' ? '' : maskJsonText(request.graphqlVariables))),
]

const protoNames = (request) => parseProtoFiles(request.grpcProtos).map((file) => file.name).join(', ')

function grpcCall(request) {
  const terms = [
    term('Method', request.grpcMethod && html`<code>${request.grpcMethod}</code>`),
    term('Proto files', protoNames(request)),
  ].filter(Boolean)
  return terms.length === 0 ? '' : html`<h4>Call</h4><dl>${terms}</dl>`
}

const grpcSection = (request) => [grpcCall(request), codeSection('Message', formatted(request.grpcMessage))]

const PROTOCOL_SECTIONS = {
  [PROTOCOL_HTTP]: [authSection, paramsSection, headersSection, bodySection, curlSection],
  [PROTOCOL_GRAPHQL]: [authSection, paramsSection, headersSection, graphqlSection, curlSection],
  [PROTOCOL_GRPC]: [authSection, (request) => pairSection('Metadata', sentHeaders(request)), grpcSection],
  [PROTOCOL_SOCKET]: [paramsSection, headersSection],
}

const STATUS_CLASSES = {
  [FAMILY_SUCCESS]: SUCCESS_CLASS,
  [FAMILY_REDIRECT]: REDIRECT_CLASS,
  [FAMILY_CLIENT_ERROR]: FAILURE_CLASS,
  [FAMILY_SERVER_ERROR]: FAILURE_CLASS,
}

const statusClass = (status) => STATUS_CLASSES[statusFamily(status)] ?? PLAIN_CLASS

function exampleBody(example) {
  if (isBinaryExample(example)) return html`<p class="note">Binary body, ${plainBytes(base64ByteLength(example.body))}.</p>`
  if (example.body.trim() === '') return html`<p class="note">No body.</p>`
  return codeBlock(formatted(example.body))
}

function exampleHeaders({ headers }) {
  if (headers.length === 0) return ''
  return html`<details><summary>${pluralize(headers.length, 'header')}</summary>${pairTable(headers)}</details>`
}

function exampleBlock(example) {
  return html`<h5><span class="status ${statusClass(example.status)}">${example.status}</span> <span dir="auto">${example.name}</span></h5>
${example.contentType ? html`<p class="note">${example.contentType}</p>` : ''}${exampleHeaders(example)}${exampleBody(example)}`
}

function examplesSection(request) {
  const examples = parseExamples(request.examples)
  return examples.length === 0 ? '' : html`<h4>Example responses</h4>${examples.map(exampleBlock)}`
}

const descriptionBlock = (text, headingOffset) => (
  text === '' ? '' : html`<div class="description md">${trusted(markdownToHtml(text, { headingOffset }))}</div>`
)

const descriptionOf = (request) => descriptionBlock(stringOr(request.description).trim(), REQUEST_HEADING_OFFSET)

function requestArticle(entry, settings) {
  const { request } = entry
  return html`<article id="${entry.anchor}" data-search="${entry.search}">
<h3><span dir="auto">${request.name}</span>${anchorLink(entry.anchor, request.name)}</h3>
<p class="endpoint">${badge(entry.badge, 'method')}<code dir="ltr">${maskUrl(request.url)}</code></p>
${descriptionOf(request)}${PROTOCOL_SECTIONS[entry.protocol].map((section) => section(request))}${settings.includeExamples ? examplesSection(request) : ''}${settings.playground ? playgroundPanel(request) : ''}
</article>
`
}

function groupSection(group, settings) {
  return html`<section id="${group.anchor}" data-group>
<h2><span dir="auto">${group.heading}</span>${anchorLink(group.anchor, group.heading)}</h2>
${descriptionBlock(group.description || '', FOLDER_HEADING_OFFSET)}${group.entries.map((entry) => requestArticle(entry, settings))}</section>
`
}

const contentsEntry = (entry) => html`<li data-search="${entry.search}"><a href="#${entry.anchor}">${badge(entry.badge, 'verb')}<bdi>${entry.request.name}</bdi></a></li>
`

function contentsGroup(group) {
  return html`<li data-group><a class="group" href="#${group.anchor}"><bdi>${group.name}</bdi></a>
<ul>
${group.entries.map(contentsEntry)}${group.groups.map(contentsGroup)}</ul>
</li>
`
}

function variablesSection(names) {
  if (names.length === 0) return ''
  return html`<section id="${VARIABLES_ID}">
<h2>Variables${anchorLink(VARIABLES_ID, 'Variables')}</h2>
<p class="intro">Values written as <code>{{name}}</code> are variables. Set each one for your environment before sending a request.</p>
<ul class="names">${names.map((name) => html`<li><code>{{${name}}}</code></li>`)}</ul>
</section>
`
}

function summaryOf(requestCount, folderCount) {
  if (requestCount === 0) return 'This collection has no requests.'
  const scope = folderCount > 0 ? ` in ${pluralize(folderCount, 'folder')}` : ''
  return `${pluralize(requestCount, 'request')}${scope}. Credentials are left out: literal secrets appear as ${REDACTED}.`
}

const ACCENT_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
const LOGO_PATTERN = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/
const VERSION_HREF_PATTERN = /^[A-Za-z0-9._%/-]+$/
const VERSION_LIMIT = 200

function readAccent(value) {
  const accent = stringOr(value).trim()
  return ACCENT_PATTERN.test(accent) ? accent : ''
}

function readLogo(value) {
  const logo = stringOr(value).trim()
  return base64ByteLength(logo.slice(logo.indexOf(',') + 1)) <= DOCS_LIMITS.logoBytes && LOGO_PATTERN.test(logo) ? logo : ''
}

function readVersions(value) {
  if (!Array.isArray(value)) return []
  return value
    .map((version) => ({ label: stringOr(version?.label).trim(), href: stringOr(version?.href).trim(), current: version?.current === true }))
    .filter((version) => version.label !== '' && VERSION_HREF_PATTERN.test(version.href))
    .slice(0, VERSION_LIMIT)
}

function readSettings(options) {
  return {
    title: stringOr(options?.title).trim() || DEFAULT_TITLE,
    includeExamples: options?.includeExamples !== false,
    playground: options?.playground === true,
    accent: readAccent(options?.accent),
    logo: readLogo(options?.logo),
    versions: readVersions(options?.versions),
  }
}

function policyOf(settings) {
  const policy = settings.playground ? PLAYGROUND_POLICY : CONTENT_POLICY
  return settings.logo ? `${policy}; img-src data:` : policy
}

function accentStyle(accent) {
  if (accent === '') return ''
  return `:root { --link: ${accent}; }
@media (prefers-color-scheme: dark) { :root { --link: ${accent}; } }
@media print { :root { --link: #000000; } }
`
}

function brandBlock(settings) {
  return html`${settings.logo ? html`<img class="logo" src="${trusted(settings.logo)}" alt="">` : ''}<p class="contents-title" dir="auto">${settings.title}</p>`
}

function versionsBlock(versions) {
  if (versions.length === 0) return ''
  return html`<nav class="versions" aria-label="Versions"><span>Version</span>${versions.map((version) => (version.current
    ? html`<strong aria-current="page">${version.label}</strong>`
    : html`<a href="${version.href}">${version.label}</a>`))}</nav>`
}

export function buildDocs(collection, options) {
  const settings = readSettings(options)
  const { requests, description, root, groups } = describeCollection(collection)
  const sections = flattenGroups(groups)
  return toSource(html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${policyOf(settings)}">
<meta name="generator" content="Gostman">
<title>${settings.title}</title>
<style>${trusted(STYLE)}${trusted(accentStyle(settings.accent))}${settings.playground ? trusted(PLAYGROUND_STYLE) : ''}</style>
</head>
<body>
<a class="skip" href="#${CONTENT_ID}">Skip to content</a>
<div class="layout">
<nav class="contents" aria-label="Contents">
${brandBlock(settings)}
${versionsBlock(settings.versions)}<input id="${FILTER_ID}" class="filter" type="search" placeholder="Filter requests" aria-label="Filter requests" hidden>
<ul>
${root.entries.map(contentsEntry)}${groups.map(contentsGroup)}</ul>
</nav>
<main id="${CONTENT_ID}">
<h1 dir="auto">${settings.title}</h1>
<p class="intro">${summaryOf(requests.length, sections.length)}</p>
${descriptionBlock(description, COLLECTION_HEADING_OFFSET)}${variablesSection(variablesUsed(requests))}${root.entries.length > 0 ? groupSection(root, settings) : ''}${sections.map((group) => groupSection(group, settings))}<footer>Generated with Gostman.</footer>
</main>
</div>
<script>${trusted(SCRIPT)}</script>
${settings.playground ? html`<script>${trusted(PLAYGROUND_SCRIPT)}</script>
` : ''}
</body>
</html>
`)
}
