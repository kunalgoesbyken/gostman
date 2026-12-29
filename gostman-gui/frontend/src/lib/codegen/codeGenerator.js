import { powershellQuote, shellQuote, shellWord } from './shellWords'
import { UNSAFE_REQUEST_SNIPPET, isSafeRequest, readsFromFile } from './snippetSafety'
import { readStored, writeStored } from '../storage/storage'
import { PROXY_NONE } from '../auth/network'
import { NO_TIMEOUT_MS } from '../request/timeout'
import { DEFAULT_PART_TYPE, formContentType, formSegments, isContentType, uploadOf } from '../request/uploadParts'
import { SECOND_MS } from '../time'

const CURL_GLOB_CHARACTERS = /[[\]{}]/
const CURL_WEB_ADDRESS = /^https?:\/\//i
const CURL_NEGOTIATE = '--negotiate -u :'
const CURL_NO_PROXY_ALL = '*'

const FIRST_PRINTABLE = 0x20
const C_ESCAPES = { '"': '\\"', '\\': '\\\\', '\n': '\\n', '\r': '\\r', '\t': '\\t' }

const quote = (text) => JSON.stringify(text)

const singleQuote = (text) => `'${text.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`

const fourDigitEscape = (code) => `\\u${code.toString(16).padStart(4, '0')}`

const bracedEscape = (code) => `\\u{${code.toString(16)}}`

function doubleQuoteWith(controlEscape, extraEscapes = {}) {
  const escapes = { ...C_ESCAPES, ...extraEscapes }
  return (text) => {
    let quoted = '"'
    for (const character of text) {
      const code = character.codePointAt(0)
      quoted += escapes[character] ?? (code < FIRST_PRINTABLE ? controlEscape(code) : character)
    }
    return `${quoted}"`
  }
}

const CSHARP_LINE_BREAKS = Object.fromEntries([0x85, 0x2028, 0x2029].map((code) => [String.fromCodePoint(code), fourDigitEscape(code)]))

const csharpQuote = doubleQuoteWith(fourDigitEscape, CSHARP_LINE_BREAKS)
const kotlinQuote = doubleQuoteWith(fourDigitEscape, { $: '\\$' })
const swiftQuote = doubleQuoteWith(bracedEscape)
const rustQuote = doubleQuoteWith(bracedEscape)
const dartQuote = doubleQuoteWith(bracedEscape, { $: '\\$' })

const isContentHeader = ({ key }) => key.toLowerCase().startsWith('content-')

const hasFilePart = (parts) => Boolean(parts?.some((part) => part.file !== undefined))

const readsFiles = ({ file, parts }) => Boolean(file) || hasFilePart(parts)

const sendsBody = ({ body, file, parts }) => Boolean(body) || Boolean(file) || Boolean(parts)

const withFormType = (headers) => [...headers, { key: 'Content-Type', value: formContentType() }]

function curlHeaderLines(headers, body) {
  const lines = headers.map(({ key, value }) => (value === '' ? `${key};` : `${key}: ${value}`))
  return body && !headers.some(isContentType) ? [...lines, 'Content-Type:'] : lines
}

const CURL_FILE_SYNTAX = /[",;\\]/

const curlFileName = (file) => (CURL_FILE_SYNTAX.test(file) ? `"${file.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"` : file)

function curlPart(part) {
  if (part.file === undefined) return `--form-string ${shellQuote(`${part.name}=${part.value}`)}`
  return `-F ${shellQuote(`${part.name}=@${curlFileName(part.file)};type=${part.contentType}`)}`
}

function curlBody({ body, file, parts }) {
  if (parts) return parts.map(curlPart)
  if (file) return [`--data-binary ${shellQuote(`@${file}`)}`]
  return body ? [`--data-raw ${shellQuote(body)}`] : []
}

function curlMethodFlag({ method, body, file, parts }) {
  const hasBody = Boolean(body || file || parts)
  if ((method === 'GET' && !hasBody) || (method === 'POST' && hasBody)) return ''
  if (method === 'HEAD' && !hasBody) return ' -I'
  return ` -X ${shellWord(method)}`
}

function curlVersionFlag(httpVersion, url) {
  if (httpVersion === '1.1') return ' --http1.1'
  if (httpVersion !== '2') return ''
  return url.startsWith('http://') ? ' --http2-prior-knowledge' : ' --http2'
}

function curlMaxTime(timeoutMs) {
  if (timeoutMs === NO_TIMEOUT_MS) return ' --max-time 0'
  return timeoutMs > 0 ? ` --max-time ${Math.ceil(timeoutMs / SECOND_MS)}` : ''
}

const CURL_PROXY_AUTH = { negotiate: '--proxy-negotiate --proxy-user :', ntlm: '--proxy-ntlm' }

function curlProxyArguments(proxy) {
  if (!proxy) return []
  if (proxy.mode === PROXY_NONE) return [`--noproxy ${shellQuote(CURL_NO_PROXY_ALL)}`]
  return [`-x ${shellQuote(proxy.address)}`, ...(proxy.bypass ? [`--noproxy ${shellQuote(proxy.bypass)}`] : []), ...(CURL_PROXY_AUTH[proxy.auth] ? [CURL_PROXY_AUTH[proxy.auth]] : [])]
}

function generateCurl(request) {
  const { url, headers, body, file, followRedirects, timeoutMs } = request
  const flags = `${curlMethodFlag(request)}${followRedirects ? ' -L' : ''}${curlMaxTime(timeoutMs)}${CURL_GLOB_CHARACTERS.test(url) ? ' --globoff' : ''}${curlVersionFlag(request.httpVersion, url)}`
  return [
    `curl${flags} ${CURL_WEB_ADDRESS.test(url) ? '' : '--url '}${shellQuote(url)}`,
    ...curlProxyArguments(request.proxy),
    ...(request.negotiate ? [CURL_NEGOTIATE] : []),
    ...curlHeaderLines(headers, Boolean(body || file)).map((line) => `-H ${shellQuote(line)}`),
    ...curlBody(request),
  ].join(' \\\n  ')
}

const blobOf = (file, contentType) => `await openAsBlob(${quote(file)}${contentType ? `, { type: ${quote(contentType)} }` : ''})`

function javaScriptForm(parts) {
  const appends = parts.map((part) => (part.file === undefined
    ? `form.append(${quote(part.name)}, ${quote(part.value)})`
    : `form.append(${quote(part.name)}, ${blobOf(part.file, part.contentType)}, ${quote(part.file)})`))
  return ['const form = new FormData()', ...appends, '']
}

function javaScriptBody({ body, file, parts }) {
  if (file) return blobOf(file)
  if (parts) return 'form'
  return body ? quote(body) : ''
}

function generateJavaScript(request) {
  const { url, headers, parts } = request
  const options = [`  method: ${quote(request.method)},`]
  if (headers.length > 0) {
    const pairs = headers.map(({ key, value }) => `    [${quote(key)}, ${quote(value)}],`)
    options.push('  headers: [', ...pairs, '  ],')
  }
  const body = javaScriptBody(request)
  if (body) options.push(`  body: ${body},`)
  return [
    ...(readsFiles(request) ? ['import { openAsBlob } from "node:fs"', ''] : []),
    ...(parts ? javaScriptForm(parts) : []),
    `fetch(${quote(url)}, {`,
    ...options,
    '})',
    '  .then((response) => response.text())',
    '  .then((text) => console.log(text))',
    '  .catch((error) => console.error(error))',
  ].join('\n')
}

const COOKIE_HEADER = 'cookie'
const HEADER_VALUE_JOIN = ', '
const COOKIE_PAIR_JOIN = '; '

function mergeRepeatedHeaders(headers) {
  const merged = new Map()
  for (const { key, value } of headers) {
    const name = key.toLowerCase()
    const existing = merged.get(name)
    const join = name === COOKIE_HEADER ? COOKIE_PAIR_JOIN : HEADER_VALUE_JOIN
    merged.set(name, existing ? { key: existing.key, value: `${existing.value}${join}${value}` } : { key, value })
  }
  return Array.from(merged.values())
}

const pythonPart = (part) => (part.file === undefined
  ? `    (${quote(part.name)}, (None, ${quote(part.value)})),`
  : `    (${quote(part.name)}, (${quote(part.file)}, open(${quote(part.file)}, "rb"), ${quote(part.contentType)})),`)

const headerObject = (headers, indent) => mergeRepeatedHeaders(headers).map(({ key, value }) => `${indent}${quote(key)}: ${quote(value)},`)

function pythonSnippet({ method, url, headers, body, file, parts }, { module, bodyName }) {
  const lines = [`import ${module}`, '', `url = ${quote(url)}`]
  const call = [quote(method), 'url']
  if (headers.length > 0) {
    lines.push('headers = {', ...headerObject(headers, '    '), '}')
    call.push('headers=headers')
  }
  if (parts) {
    lines.push('files = [', ...parts.map(pythonPart), ']')
    call.push('files=files')
  } else if (file) {
    lines.push(`${bodyName} = open(${quote(file)}, "rb")`)
    call.push(`${bodyName}=${bodyName}`)
  } else if (body) {
    lines.push(`${bodyName} = ${quote(body)}.encode("utf-8")`)
    call.push(`${bodyName}=${bodyName}`)
  }
  return [
    ...lines,
    '',
    `response = ${module}.request(${call.join(', ')})`,
    '',
    'print(response.status_code)',
    'print(response.text)',
  ].join('\n')
}

const generatePython = (request) => pythonSnippet(request, { module: 'requests', bodyName: 'data' })

const generateHttpx = (request) => pythonSnippet(request, { module: 'httpx', bodyName: 'content' })

const GO_PANIC = ['\tif err != nil {', '\t\tpanic(err)', '\t}']

const GO_ADD_FILE = [
  '',
  'func addFile(form *multipart.Writer, field, path string) {',
  '\tpart, err := form.CreateFormFile(field, path)',
  ...GO_PANIC,
  '\tdata, err := os.ReadFile(path)',
  ...GO_PANIC,
  '\tif _, err := part.Write(data); err != nil {',
  '\t\tpanic(err)',
  '\t}',
  '}',
]

const goPart = (part) => (part.file === undefined
  ? `\tform.WriteField(${quote(part.name)}, ${quote(part.value)})`
  : `\taddFile(form, ${quote(part.name)}, ${quote(part.file)})`)

function goBody({ body, file, parts }) {
  if (parts) {
    const setup = ['\tvar body bytes.Buffer', '\tform := multipart.NewWriter(&body)', ...parts.map(goPart), '\tform.Close()', '']
    return { imports: ['"bytes"', '"mime/multipart"', ...(hasFilePart(parts) ? ['"os"'] : [])], setup, reader: '&body' }
  }
  if (file) return { imports: ['"os"'], setup: [`\tfile, err := os.Open(${quote(file)})`, ...GO_PANIC, '\tdefer file.Close()', ''], reader: 'file' }
  if (body) return { imports: ['"strings"'], setup: [], reader: `strings.NewReader(${quote(body)})` }
  return { imports: [], setup: [], reader: 'nil' }
}

function generateGo(request) {
  const { method, url, headers, parts } = request
  const sent = goBody(request)
  const imports = ['"fmt"', '"io"', '"net/http"', ...sent.imports].sort()
  return [
    'package main',
    '',
    'import (',
    ...imports.map((name) => `\t${name}`),
    ')',
    '',
    'func main() {',
    ...sent.setup,
    `\treq, err := http.NewRequest(${quote(method)}, ${quote(url)}, ${sent.reader})`,
    ...GO_PANIC,
    ...headers.map(({ key, value }) => `\treq.Header.Add(${quote(key)}, ${quote(value)})`),
    ...(parts ? ['\treq.Header.Set("Content-Type", form.FormDataContentType())'] : []),
    '',
    '\tresp, err := http.DefaultClient.Do(req)',
    '\tif err != nil {',
    '\t\tpanic(err)',
    '\t}',
    '\tdefer resp.Body.Close()',
    '',
    '\tresponseBody, err := io.ReadAll(resp.Body)',
    '\tif err != nil {',
    '\t\tpanic(err)',
    '\t}',
    '\tfmt.Println(resp.Status)',
    '\tfmt.Println(string(responseBody))',
    '}',
    ...(hasFilePart(parts) ? GO_ADD_FILE : []),
  ].join('\n')
}

const phpPart = (part) => (part.file === undefined
  ? `    ${singleQuote(part.name)} => ${singleQuote(part.value)},`
  : `    ${singleQuote(part.name)} => new CURLFile(${singleQuote(part.file)}, ${singleQuote(part.contentType)}, ${singleQuote(part.file)}),`)

function phpFields({ body, file, parts }) {
  if (parts) return ['curl_setopt($ch, CURLOPT_POSTFIELDS, [', ...parts.map(phpPart), ']);']
  if (file) return [`curl_setopt($ch, CURLOPT_POSTFIELDS, file_get_contents(${singleQuote(file)}));`]
  return body ? [`curl_setopt($ch, CURLOPT_POSTFIELDS, ${singleQuote(body)});`] : []
}

function generatePhp(request) {
  const { method, url, headers, body } = request
  const headerLines = curlHeaderLines(headers, body)
  const options = [
    `curl_setopt($ch, CURLOPT_URL, ${singleQuote(url)});`,
    `curl_setopt($ch, CURLOPT_CUSTOMREQUEST, ${singleQuote(method)});`,
    'curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);',
  ]
  if (headerLines.length > 0) {
    options.push('curl_setopt($ch, CURLOPT_HTTPHEADER, [', ...headerLines.map((line) => `    ${singleQuote(line)},`), ']);')
  }
  options.push(...phpFields(request))
  return [
    '<?php',
    '',
    '$ch = curl_init();',
    '',
    ...options,
    '',
    '$response = curl_exec($ch);',
    '$statusCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);',
    'curl_close($ch);',
    '',
    'echo $statusCode . PHP_EOL;',
    'echo $response . PHP_EOL;',
  ].join('\n')
}

const javaSegment = (segment) => (typeof segment === 'string'
  ? `        form.write(${quote(segment)}.getBytes(StandardCharsets.UTF_8));`
  : `        form.write(Files.readAllBytes(Path.of(${quote(segment.file)})));`)

function javaBody({ body, file, parts }) {
  if (parts) {
    return {
      imports: ['import java.io.ByteArrayOutputStream;', 'import java.nio.charset.StandardCharsets;', 'import java.nio.file.Files;', 'import java.nio.file.Path;'],
      setup: ['        ByteArrayOutputStream form = new ByteArrayOutputStream();', ...formSegments(parts).map(javaSegment), ''],
      publisher: 'HttpRequest.BodyPublishers.ofByteArray(form.toByteArray())',
    }
  }
  if (file) return { imports: ['import java.nio.file.Path;'], setup: [], publisher: `HttpRequest.BodyPublishers.ofFile(Path.of(${quote(file)}))` }
  return { imports: [], setup: [], publisher: body ? `HttpRequest.BodyPublishers.ofString(${quote(body)})` : 'HttpRequest.BodyPublishers.noBody()' }
}

function generateJava(request) {
  const { method, url, parts } = request
  const { imports, setup, publisher } = javaBody(request)
  const headers = parts ? withFormType(request.headers) : request.headers
  return [
    ...imports,
    'import java.net.URI;',
    'import java.net.http.HttpClient;',
    'import java.net.http.HttpRequest;',
    'import java.net.http.HttpResponse;',
    '',
    'public class Main {',
    '    public static void main(String[] args) throws Exception {',
    '        HttpClient client = HttpClient.newHttpClient();',
    '',
    ...setup,
    '        HttpRequest request = HttpRequest.newBuilder()',
    `            .uri(URI.create(${quote(url)}))`,
    ...headers.map(({ key, value }) => `            .header(${quote(key)}, ${quote(value)})`),
    `            .method(${quote(method)}, ${publisher})`,
    '            .build();',
    '',
    '        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());',
    '',
    '        System.out.println(response.statusCode());',
    '        System.out.println(response.body());',
    '    }',
    '}',
  ].join('\n')
}

const csharpPart = (part) => (part.file === undefined
  ? `form.Add(new StringContent(${csharpQuote(part.value)}), ${csharpQuote(part.name)});`
  : `form.Add(new ByteArrayContent(File.ReadAllBytes(${csharpQuote(part.file)})) { Headers = { ContentType = MediaTypeHeaderValue.Parse(${csharpQuote(part.contentType)}) } }, ${csharpQuote(part.name)}, ${csharpQuote(part.file)});`)

function csharpContent({ body, file, parts }) {
  if (parts) return ['using var form = new MultipartFormDataContent();', ...parts.map(csharpPart), 'request.Content = form;']
  if (file) return [`request.Content = new ByteArrayContent(File.ReadAllBytes(${csharpQuote(file)}));`]
  return [`request.Content = new ByteArrayContent(Encoding.UTF8.GetBytes(${csharpQuote(body)}));`]
}

function generateCSharp(request) {
  const { method, url, headers, parts } = request
  const hasContent = sendsBody(request)
  const contentLines = hasContent
    ? [
        ...csharpContent(request),
        ...headers.filter(isContentHeader).map(({ key, value }) => `request.Content.Headers.TryAddWithoutValidation(${csharpQuote(key)}, ${csharpQuote(value)});`),
      ]
    : []
  const requestHeaders = hasContent ? headers.filter((header) => !isContentHeader(header)) : headers
  return [
    ...(hasFilePart(parts) ? ['using System.Net.Http.Headers;'] : []),
    'using System.Text;',
    '',
    'using var client = new HttpClient();',
    `using var request = new HttpRequestMessage(new HttpMethod(${csharpQuote(method)}), ${csharpQuote(url)});`,
    ...contentLines,
    ...requestHeaders.map(({ key, value }) => `request.Headers.TryAddWithoutValidation(${csharpQuote(key)}, ${csharpQuote(value)});`),
    '',
    'using var response = await client.SendAsync(request);',
    'Console.WriteLine((int)response.StatusCode);',
    'Console.WriteLine(await response.Content.ReadAsStringAsync());',
  ].join('\n')
}

const rubyPart = (part) => (part.file === undefined
  ? `  [${singleQuote(part.name)}, ${singleQuote(part.value)}],`
  : `  [${singleQuote(part.name)}, File.open(${singleQuote(part.file)}), { filename: ${singleQuote(part.file)}, content_type: ${singleQuote(part.contentType)} }],`)

function rubyBody({ body, file, parts }) {
  if (parts) return ['request.set_form([', ...parts.map(rubyPart), "], 'multipart/form-data')"]
  if (file) return [`request.body = File.binread(${singleQuote(file)})`]
  return body ? [`request.body = ${singleQuote(body)}`] : []
}

function generateRuby(request) {
  const { method, url, headers } = request
  const expectsBody = method !== 'HEAD'
  return [
    "require 'net/http'",
    "require 'uri'",
    '',
    `uri = URI(${singleQuote(url)})`,
    'http = Net::HTTP.new(uri.host, uri.port)',
    "http.use_ssl = uri.scheme == 'https'",
    '',
    `request = Net::HTTPGenericRequest.new(${singleQuote(method)}, ${sendsBody(request)}, ${expectsBody}, uri.request_uri)`,
    ...headers.map(({ key, value }) => `request.add_field(${singleQuote(key)}, ${singleQuote(value)})`),
    ...rubyBody(request),
    '',
    'response = http.request(request)',
    'puts response.code',
    'puts response.body',
  ].join('\n')
}

const swiftFile = (file) => `try Data(contentsOf: URL(fileURLWithPath: ${swiftQuote(file)}))`

const swiftSegment = (segment) => (typeof segment === 'string'
  ? `form.append(${swiftQuote(segment)}.data(using: .utf8)!)`
  : `form.append(${swiftFile(segment.file)})`)

function swiftBody({ body, file, parts }) {
  if (parts) return ['var form = Data()', ...formSegments(parts).map(swiftSegment), 'request.httpBody = form']
  if (file) return [`request.httpBody = ${swiftFile(file)}`]
  return body ? [`request.httpBody = ${swiftQuote(body)}.data(using: .utf8)`] : []
}

function generateSwift(request) {
  const { method, url, parts } = request
  const headers = parts ? withFormType(request.headers) : request.headers
  return [
    'import Foundation',
    '',
    `var request = URLRequest(url: URL(string: ${swiftQuote(url)})!)`,
    `request.httpMethod = ${swiftQuote(method)}`,
    ...headers.map(({ key, value }) => `request.addValue(${swiftQuote(value)}, forHTTPHeaderField: ${swiftQuote(key)})`),
    ...swiftBody(request),
    '',
    'let (data, response) = try await URLSession.shared.data(for: request)',
    'print((response as! HTTPURLResponse).statusCode)',
    'print(String(decoding: data, as: UTF8.self))',
  ].join('\n')
}

const kotlinSegment = (segment) => (typeof segment === 'string'
  ? `    form.write(${kotlinQuote(segment)}.toByteArray())`
  : `    form.write(File(${kotlinQuote(segment.file)}).readBytes())`)

function kotlinBody({ body, file, parts }) {
  if (parts) {
    return {
      imports: ['import java.io.ByteArrayOutputStream', 'import java.io.File'],
      setup: ['    val form = ByteArrayOutputStream()', ...formSegments(parts).map(kotlinSegment), ''],
      publisher: 'HttpRequest.BodyPublishers.ofByteArray(form.toByteArray())',
    }
  }
  if (file) return { imports: ['import java.nio.file.Path'], setup: [], publisher: `HttpRequest.BodyPublishers.ofFile(Path.of(${kotlinQuote(file)}))` }
  return { imports: [], setup: [], publisher: body ? `HttpRequest.BodyPublishers.ofString(${kotlinQuote(body)})` : 'HttpRequest.BodyPublishers.noBody()' }
}

function generateKotlin(request) {
  const { method, url, parts } = request
  const { imports, setup, publisher } = kotlinBody(request)
  const headers = parts ? withFormType(request.headers) : request.headers
  return [
    ...imports,
    'import java.net.URI',
    'import java.net.http.HttpClient',
    'import java.net.http.HttpRequest',
    'import java.net.http.HttpResponse',
    '',
    'fun main() {',
    '    val client = HttpClient.newHttpClient()',
    ...setup,
    '    val request = HttpRequest.newBuilder()',
    `        .uri(URI.create(${kotlinQuote(url)}))`,
    ...headers.map(({ key, value }) => `        .header(${kotlinQuote(key)}, ${kotlinQuote(value)})`),
    `        .method(${kotlinQuote(method)}, ${publisher})`,
    '        .build()',
    '',
    '    val response = client.send(request, HttpResponse.BodyHandlers.ofString())',
    '    println(response.statusCode())',
    '    println(response.body())',
    '}',
  ].join('\n')
}

const rustPart = (part) => (part.file === undefined
  ? `        .text(${rustQuote(part.name)}, ${rustQuote(part.value)})`
  : `        .file(${rustQuote(part.name)}, ${rustQuote(part.file)})?`)

function rustForm(parts) {
  const lines = ['    let form = reqwest::blocking::multipart::Form::new()', ...parts.map(rustPart)]
  return [...lines.slice(0, -1), `${lines.at(-1)};`]
}

function rustBody({ body, file, parts }) {
  if (parts) return ['        .multipart(form)']
  if (file) return [`        .body(std::fs::read(${rustQuote(file)})?)`]
  return body ? [`        .body(${rustQuote(body)})`] : []
}

function generateRust(request) {
  const { method, url, headers, parts } = request
  return [
    'fn main() -> Result<(), Box<dyn std::error::Error>> {',
    '    let client = reqwest::blocking::Client::new();',
    ...(parts ? rustForm(parts) : []),
    '    let response = client',
    `        .request(reqwest::Method::from_bytes(${rustQuote(method)}.as_bytes())?, ${rustQuote(url)})`,
    ...headers.map(({ key, value }) => `        .header(${rustQuote(key)}, ${rustQuote(value)})`),
    ...rustBody(request),
    '        .send()?;',
    '',
    '    println!("{}", response.status());',
    '    println!("{}", response.text()?);',
    '    Ok(())',
    '}',
  ].join('\n')
}

const dartPart = (part) => (part.file === undefined
  ? `  request.fields[${dartQuote(part.name)}] = ${dartQuote(part.value)};`
  : `  request.files.add(await http.MultipartFile.fromPath(${dartQuote(part.name)}, ${dartQuote(part.file)}));`)

function dartBody({ body, file, parts }) {
  if (parts) return parts.map(dartPart)
  if (file) return [`  request.bodyBytes = await File(${dartQuote(file)}).readAsBytes();`]
  return body ? [`  request.bodyBytes = utf8.encode(${dartQuote(body)});`] : []
}

function dartImports({ body, file }) {
  if (file) return ["import 'dart:io';", '']
  return body ? ["import 'dart:convert';", ''] : []
}

function generateDart(request) {
  const { method, url, headers, parts } = request
  const merged = mergeRepeatedHeaders(headers)
  return [
    ...dartImports(request),
    "import 'package:http/http.dart' as http;",
    '',
    'Future<void> main() async {',
    `  final request = http.${parts ? 'MultipartRequest' : 'Request'}(${dartQuote(method)}, Uri.parse(${dartQuote(url)}));`,
    ...(merged.length > 0
      ? ['  request.headers.addAll({', ...merged.map(({ key, value }) => `    ${dartQuote(key)}: ${dartQuote(value)},`), '  });']
      : []),
    ...dartBody(request),
    '',
    '  final response = await http.Response.fromStream(await request.send());',
    '  print(response.statusCode);',
    '  print(response.body);',
    '}',
  ].join('\n')
}

const powershellPart = (part) => (part.file === undefined
  ? `    ${powershellQuote(part.name)} = ${powershellQuote(part.value)}`
  : `    ${powershellQuote(part.name)} = Get-Item -LiteralPath ${powershellQuote(part.file)}`)

function powershellBody({ body, file, parts }, lines, call) {
  if (parts) {
    lines.push('$form = @{', ...parts.map(powershellPart), '}')
    call.push('-Form $form')
  } else if (file) {
    call.push(`-InFile ([WildcardPattern]::Escape(${powershellQuote(file)}))`)
  } else if (body) {
    lines.push(`$body = [System.Text.Encoding]::UTF8.GetBytes(${powershellQuote(body)})`)
    call.push('-Body $body')
  }
}

function generatePowerShell(request) {
  const { method, url, headers } = request
  const merged = mergeRepeatedHeaders(headers)
  const contentType = merged.find(isContentType)
  const others = merged.filter((header) => header !== contentType)
  const lines = []
  const call = [`-Uri ${powershellQuote(url)}`, `-Method ${powershellQuote(method)}`, '-UseBasicParsing']
  if (request.negotiate) call.push('-UseDefaultCredentials')
  if (others.length > 0) {
    lines.push('$headers = @{', ...others.map(({ key, value }) => `    ${powershellQuote(key)} = ${powershellQuote(value)}`), '}')
    call.push('-Headers $headers')
  }
  if (contentType) call.push(`-ContentType ${powershellQuote(contentType.value)}`)
  powershellBody(request, lines, call)
  return [
    ...lines,
    ...(lines.length > 0 ? [''] : []),
    `$response = Invoke-WebRequest ${call.join(' ')}`,
    '$response.StatusCode',
    '$response.Content',
  ].join('\n')
}

const contentTypeOf = (headers) => headers.find(isContentType)?.value

const withoutContentType = (headers) => headers.filter((header) => !isContentType(header))

function generateAxios(request) {
  const { method, url, headers, body, file, parts } = request
  const options = [`  method: ${quote(method)},`, `  url: ${quote(url)},`]
  if (headers.length > 0) options.push('  headers: {', ...headerObject(headers, '    '), '  },')
  if (parts) options.push('  data: form,')
  else if (file) options.push(`  data: createReadStream(${quote(file)}),`)
  else if (body) options.push(`  data: ${quote(body)},`)
  options.push('  validateStatus: () => true,')
  return [
    'import axios from "axios"',
    ...(file || hasFilePart(parts) ? ['import { createReadStream, openAsBlob } from "node:fs"'] : []),
    '',
    ...(parts ? [...javaScriptForm(parts)] : []),
    'const response = await axios.request({',
    ...options,
    '})',
    '',
    'console.log(response.status)',
    'console.log(response.data)',
  ].join('\n')
}

const nodeWrite = (segment) => (typeof segment === 'string'
  ? `request.write(${quote(segment)})`
  : `request.write(readFileSync(${quote(segment.file)}))`)

function nodeEnding({ body, file, parts }) {
  if (parts) return [...formSegments(parts).map(nodeWrite), 'request.end()']
  if (file) return [`createReadStream(${quote(file)}).pipe(request)`]
  return [body ? `request.end(${quote(body)})` : 'request.end()']
}

function generateNode(request) {
  const { method, url, parts } = request
  const headers = parts ? withFormType(request.headers) : request.headers
  const module = url.startsWith('https:') ? 'https' : 'http'
  const fsImports = [...(request.file ? ['createReadStream'] : []), ...(hasFilePart(parts) ? ['readFileSync'] : [])]
  return [
    `import ${module} from "node:${module}"`,
    ...(fsImports.length > 0 ? [`import { ${fsImports.join(', ')} } from "node:fs"`] : []),
    '',
    `const request = ${module}.request(${quote(url)}, {`,
    `  method: ${quote(method)},`,
    ...(headers.length > 0 ? ['  headers: {', ...headerObject(headers, '    '), '  },'] : []),
    '}, (response) => {',
    '  const chunks = []',
    '  response.on("data", (chunk) => chunks.push(chunk))',
    '  response.on("end", () => {',
    '    console.log(response.statusCode)',
    '    console.log(Buffer.concat(chunks).toString())',
    '  })',
    '})',
    '',
    'request.on("error", (error) => console.error(error))',
    ...nodeEnding(request),
  ].join('\n')
}

const OKHTTP_BODY_REQUIRED = ['POST', 'PUT', 'PATCH', 'PROPPATCH', 'REPORT']

const okhttpMediaType = (headers) => {
  const type = contentTypeOf(headers)
  return type ? `MediaType.parse(${quote(type)})` : 'null'
}

const okhttpPart = (part) => (part.file === undefined
  ? `            .addFormDataPart(${quote(part.name)}, ${quote(part.value)})`
  : `            .addFormDataPart(${quote(part.name)}, ${quote(part.file)}, RequestBody.create(new File(${quote(part.file)}), MediaType.parse(${quote(part.contentType)})))`)

function okhttpBody({ method, headers, body, file, parts }) {
  if (parts) return ['        RequestBody body = new MultipartBody.Builder()', '            .setType(MultipartBody.FORM)', ...parts.map(okhttpPart), '            .build();']
  if (file) return [`        RequestBody body = RequestBody.create(new File(${quote(file)}), ${okhttpMediaType(headers)});`]
  if (body) return [`        RequestBody body = RequestBody.create(${quote(body)}, ${okhttpMediaType(headers)});`]
  if (OKHTTP_BODY_REQUIRED.includes(method.toUpperCase())) return ['        RequestBody body = RequestBody.create(new byte[0], null);']
  return ['        RequestBody body = null;']
}

function generateOkHttp(request) {
  const { method, url, parts } = request
  const sendsContent = sendsBody(request)
  const headers = sendsContent && !parts ? withoutContentType(request.headers) : request.headers
  return [
    ...(readsFiles(request) ? ['import java.io.File;'] : []),
    'import java.io.IOException;',
    'import okhttp3.*;',
    '',
    'public class Main {',
    '    public static void main(String[] args) throws IOException {',
    '        OkHttpClient client = new OkHttpClient();',
    '',
    ...okhttpBody(request),
    '        Request request = new Request.Builder()',
    `            .url(${quote(url)})`,
    ...headers.map(({ key, value }) => `            .addHeader(${quote(key)}, ${quote(value)})`),
    `            .method(${quote(method)}, body)`,
    '            .build();',
    '',
    '        try (Response response = client.newCall(request).execute()) {',
    '            System.out.println(response.code());',
    '            System.out.println(response.body().string());',
    '        }',
    '    }',
    '}',
  ].join('\n')
}

const restSharpPart = (part) => (part.file === undefined
  ? `request.AddParameter(${csharpQuote(part.name)}, ${csharpQuote(part.value)});`
  : `request.AddFile(${csharpQuote(part.name)}, ${csharpQuote(part.file)}, ${csharpQuote(part.contentType)});`)

const capitalized = (text) => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase()

function restSharpBody({ headers, body, file, parts }) {
  const type = contentTypeOf(headers)
  if (parts) return ['request.AlwaysMultipartFormData = true;', ...parts.map(restSharpPart)]
  if (file) return [`request.AddParameter(${csharpQuote(type || DEFAULT_PART_TYPE)}, File.ReadAllBytes(${csharpQuote(file)}), ParameterType.RequestBody);`]
  if (body) return [`request.AddStringBody(${csharpQuote(body)}, ${csharpQuote(type || 'text/plain')});`]
  return []
}

function generateRestSharp(request) {
  const { method, url, parts } = request
  const headers = sendsBody(request) && !parts ? withoutContentType(request.headers) : request.headers
  return [
    'using RestSharp;',
    '',
    'using var client = new RestClient();',
    `var request = new RestRequest(${csharpQuote(url)}, Method.${capitalized(method)});`,
    ...headers.map(({ key, value }) => `request.AddHeader(${csharpQuote(key)}, ${csharpQuote(value)});`),
    ...restSharpBody(request),
    '',
    'var response = await client.ExecuteAsync(request);',
    'Console.WriteLine((int)response.StatusCode);',
    'Console.WriteLine(response.Content);',
  ].join('\n')
}

const guzzlePart = (part) => (part.file === undefined
  ? `        ['name' => ${singleQuote(part.name)}, 'contents' => ${singleQuote(part.value)}],`
  : `        ['name' => ${singleQuote(part.name)}, 'contents' => fopen(${singleQuote(part.file)}, 'r'), 'filename' => ${singleQuote(part.file)}, 'headers' => ['Content-Type' => ${singleQuote(part.contentType)}]],`)

function guzzleOptions({ headers, body, file, parts }) {
  const options = []
  if (headers.length > 0) {
    options.push("    'headers' => [", ...mergeRepeatedHeaders(headers).map(({ key, value }) => `        ${singleQuote(key)} => ${singleQuote(value)},`), '    ],')
  }
  if (parts) options.push("    'multipart' => [", ...parts.map(guzzlePart), '    ],')
  else if (file) options.push(`    'body' => fopen(${singleQuote(file)}, 'r'),`)
  else if (body) options.push(`    'body' => ${singleQuote(body)},`)
  return options
}

function generateGuzzle(request) {
  return [
    '<?php',
    '',
    "require 'vendor/autoload.php';",
    '',
    "$client = new GuzzleHttp\\Client(['http_errors' => false]);",
    '',
    `$response = $client->request(${singleQuote(request.method)}, ${singleQuote(request.url)}, [`,
    ...guzzleOptions(request),
    ']);',
    '',
    'echo $response->getStatusCode() . PHP_EOL;',
    'echo $response->getBody() . PHP_EOL;',
  ].join('\n')
}

const httpieHeader = ({ key, value }) => shellQuote(value === '' ? `${key};` : `${key}:${value}`)

const httpiePart = (part) => (part.file === undefined
  ? shellQuote(`${part.name}=${part.value}`)
  : shellQuote(`${part.name}@${part.file};type=${part.contentType}`))

const HTTPIE_CANNOT_WRITE = '# HTTPie reads a file when a value starts with @ or <, when a file name contains ;, and treats : ; = @ and a backslash in a form field name as syntax, so this request cannot be written as an HTTPie command.'

const HTTPIE_ITEM_SYNTAX = /[:;=@\\]/

const textPartValues = (parts = []) => parts.filter((part) => part.file === undefined).map((part) => part.value)

const httpieReadsFile = ({ headers, parts = [] }) => (
  [...headers.map(({ value }) => value), ...textPartValues(parts)].some(readsFromFile)
  || parts.some((part) => part.file?.includes(';') || HTTPIE_ITEM_SYNTAX.test(part.name))
)

function generateHttpie(request) {
  if (httpieReadsFile(request)) return HTTPIE_CANNOT_WRITE
  const { method, url, headers, body, file, parts } = request
  const options = ['http', ...(file ? [] : ['--ignore-stdin']), ...(parts ? ['--multipart'] : []), ...(body ? [`--raw=${shellQuote(body)}`] : [])]
  const command = [...options, '--', shellWord(method), shellQuote(url)]
  const items = [...headers.map(httpieHeader), ...(parts ? parts.map(httpiePart) : [])]
  const lines = [command.join(' '), ...items]
  if (file) lines.push(`< ${shellQuote(file)}`)
  return lines.join(' \\\n  ')
}

const printfText = (text) => shellQuote(text.replaceAll('\\', '\\\\').replaceAll('\r', '\\r').replaceAll('\n', '\\n'))

const wgetSegment = (segment) => (typeof segment === 'string'
  ? `  printf '%b' ${printfText(segment)}`
  : `  cat -- ${shellQuote(segment.file)}`)

const wgetFormFile = (parts) => ['{', ...formSegments(parts).map(wgetSegment), '} > form-body.tmp']

function generateWget(request) {
  const { method, url, body, file, parts } = request
  const headers = parts ? withFormType(request.headers) : request.headers
  const flags = ['--server-response', '--content-on-error', '--max-redirect=0', `--method=${shellWord(method)}`]
  const options = [
    ...flags,
    ...headers.map(({ key, value }) => `--header=${shellQuote(`${key}: ${value}`)}`),
    ...(parts ? ['--body-file=form-body.tmp'] : []),
    ...(file ? [`--body-file=${shellQuote(file)}`] : []),
    ...(body ? [`--body-data=${shellQuote(body)}`] : []),
    '-O -',
    shellQuote(url),
  ]
  return [...(parts ? wgetFormFile(parts) : []), `wget ${options.join(' \\\n  ')}`].join('\n')
}

export const SNIPPET_LANGUAGES = [
  { id: 'curl', label: 'cURL', generate: generateCurl },
  { id: 'javascript', label: 'JavaScript', generate: generateJavaScript },
  { id: 'axios', label: 'JavaScript (axios)', generate: generateAxios },
  { id: 'node', label: 'Node.js (http)', generate: generateNode },
  { id: 'python', label: 'Python', generate: generatePython },
  { id: 'httpx', label: 'Python (httpx)', generate: generateHttpx },
  { id: 'go', label: 'Go', generate: generateGo },
  { id: 'java', label: 'Java', generate: generateJava },
  { id: 'okhttp', label: 'Java (OkHttp)', generate: generateOkHttp },
  { id: 'kotlin', label: 'Kotlin', generate: generateKotlin },
  { id: 'csharp', label: 'C#', generate: generateCSharp },
  { id: 'restsharp', label: 'C# (RestSharp)', generate: generateRestSharp },
  { id: 'php', label: 'PHP', generate: generatePhp },
  { id: 'guzzle', label: 'PHP (Guzzle)', generate: generateGuzzle },
  { id: 'ruby', label: 'Ruby', generate: generateRuby },
  { id: 'swift', label: 'Swift', generate: generateSwift },
  { id: 'rust', label: 'Rust', generate: generateRust },
  { id: 'dart', label: 'Dart', generate: generateDart },
  { id: 'powershell', label: 'PowerShell', generate: generatePowerShell },
  { id: 'httpie', label: 'HTTPie', generate: generateHttpie },
  { id: 'wget', label: 'wget', generate: generateWget },
]

const LANGUAGE_KEY = 'gostman.codeLanguage'

export function rememberedLanguage() {
  const stored = readStored(LANGUAGE_KEY)
  return SNIPPET_LANGUAGES.some(({ id }) => id === stored) ? stored : SNIPPET_LANGUAGES[0].id
}

export const rememberLanguage = (id) => writeStored(LANGUAGE_KEY, id)

export const BODY_SNIPPET_ID = 'body'

export const curlOptionsOf = (request) => ({ followRedirects: !request.options?.noFollowRedirects, timeoutMs: request.options?.timeoutMs })

export function generateAllSnippets(prepared, options = {}) {
  const headers = prepared.headers || []
  const upload = uploadOf(prepared)
  const request = {
    method: prepared.method,
    url: prepared.url,
    httpVersion: prepared.httpVersion,
    negotiate: prepared.negotiate === true,
    proxy: prepared.proxy,
    followRedirects: options.followRedirects === true,
    timeoutMs: options.timeoutMs,
    headers: upload.parts ? headers.filter((header) => !isContentType(header)) : headers,
    body: upload.file || upload.parts ? '' : prepared.body || '',
    ...upload,
  }
  const snippets = Object.fromEntries(SNIPPET_LANGUAGES.map(({ id, generate }) => [id, isSafeRequest(request) ? generate(request) : UNSAFE_REQUEST_SNIPPET]))
  return { ...snippets, [BODY_SNIPPET_ID]: request.body }
}
