import commandWrappers from '../../../../../engine/command_wrappers.json'

const CURL_PROGRAMS = new Set(['curl', 'curl.exe'])
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/
const LOOKUP_OPTIONS = new Set(['-v', '-V'])
const PROMPTS = ['$ ', '% ', '> ']
const BACKSLASH = '\\'
const CONTINUATIONS = [BACKSLASH, '^', '`']
const SINGLE = "'"
const DOUBLE = '"'
const ANSI = "$'"
const DOLLAR = '$'
const COMMENT = '#'
const CMD_QUOTE = '^"'
const CLOSERS = { [SINGLE]: SINGLE, [ANSI]: SINGLE, [DOUBLE]: DOUBLE }
const ESCAPING = new Set(['', DOUBLE, ANSI])

const withoutPrompt = (line) => {
  const trimmed = line.trimStart()
  const prompt = PROMPTS.find((mark) => trimmed.startsWith(mark))
  return prompt ? trimmed.slice(prompt.length).trimStart() : trimmed
}

const programName = (word) => word.slice(Math.max(word.lastIndexOf('/'), word.lastIndexOf(BACKSLASH)) + 1).toLowerCase()

function commandWord(line) {
  let wrapper = ''
  let skipsValue = false
  for (const word of withoutPrompt(line).split(/\s+/)) {
    if (skipsValue) {
      skipsValue = false
      continue
    }
    skipsValue = Boolean(commandWrappers[wrapper]?.includes(word))
    if (Object.hasOwn(commandWrappers, word)) wrapper = word
    else if (wrapper === 'command' && LOOKUP_OPTIONS.has(word)) return ''
    else if (!ASSIGNMENT.test(word) && !(wrapper && word.startsWith('-'))) return word
  }
  return ''
}

const startsCurl = (line) => CURL_PROGRAMS.has(programName(commandWord(line)))

const continues = (line) => CONTINUATIONS.some((mark) => line.trimEnd().endsWith(mark))

const startsWord = (char) => char === undefined || /\s/.test(char)

function separatorLength(line, index) {
  const char = line[index]
  const next = line[index + 1]
  if (char === ';') return 1
  if (char === '&') return next === '&' ? 2 : Number(startsWord(line[index - 1]) && next !== '>')
  return char === '|' && (next === '|' || next === '&') ? 2 : Number(char === '|')
}

const scanLine = (line, quote) => {
  let open = quote
  const cuts = []
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    if (ESCAPING.has(open) && char === BACKSLASH) index += 1
    else if (open !== '') open = char === CLOSERS[open] ? '' : open
    else if (char === DOLLAR && line[index + 1] === SINGLE) {
      open = ANSI
      index += 1
    } else if (char === SINGLE || char === DOUBLE) open = char
    else if (char === COMMENT && startsWord(line[index - 1])) break
    else {
      const length = separatorLength(line, index)
      if (length > 0) cuts.push({ from: index, to: index + length })
      index += Math.max(length - 1, 0)
    }
  }
  return { open, cuts }
}

const scanQuotes = (line, quote) => scanLine(line, quote).open

function commandsOnLine(line, quote) {
  const cuts = line.includes(CMD_QUOTE) ? [] : scanLine(line, quote).cuts.filter(({ to }) => startsCurl(line.slice(to)))
  return [line.slice(0, cuts[0]?.from), ...cuts.map(({ to }, position) => line.slice(to, cuts[position + 1]?.from))]
}

const openQuote = (command, line, quote) => (command.includes(CMD_QUOTE) ? '' : scanQuotes(line, quote))

export const curlCommands = (text) => {
  const commands = []
  let quote = ''
  let previous = ''
  for (const physical of text.replace(/\r\n/g, '\n').split('\n')) {
    for (const line of commandsOnLine(physical, quote)) {
      const inQuote = quote !== ''
      if (!inQuote && startsCurl(line) && !continues(previous)) {
        const command = withoutPrompt(line)
        commands.push(command)
        quote = openQuote(command, command, '')
      } else if (commands.length > 0) {
        commands[commands.length - 1] += `\n${line}`
        if (inQuote || continues(previous)) quote = openQuote(commands[commands.length - 1], line, quote)
      }
      previous = line
    }
  }
  return commands.map((command) => command.trimEnd())
}

export const isCurlPaste = (text) => startsCurl(text.trimStart().split('\n', 1)[0])
