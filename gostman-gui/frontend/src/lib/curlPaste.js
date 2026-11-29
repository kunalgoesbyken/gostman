const CURL_PROGRAMS = new Set(['curl', 'curl.exe'])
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

const startsCurl = (line) => CURL_PROGRAMS.has(programName(withoutPrompt(line).split(/\s/, 1)[0]))

const continues = (line) => CONTINUATIONS.some((mark) => line.trimEnd().endsWith(mark))

const startsWord = (char) => char === undefined || /\s/.test(char)

const scanQuotes = (line, quote) => {
  let open = quote
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    if (ESCAPING.has(open) && char === BACKSLASH) index += 1
    else if (open !== '') open = char === CLOSERS[open] ? '' : open
    else if (char === DOLLAR && line[index + 1] === SINGLE) {
      open = ANSI
      index += 1
    } else if (char === SINGLE || char === DOUBLE) open = char
    else if (char === COMMENT && startsWord(line[index - 1])) break
  }
  return open
}

const openQuote = (command, line, quote) => (command.includes(CMD_QUOTE) ? '' : scanQuotes(line, quote))

export const curlCommands = (text) => {
  const commands = []
  let quote = ''
  let previous = ''
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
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
  return commands.map((command) => command.trimEnd())
}

export const isCurlPaste = (text) => startsCurl(text.trimStart().split('\n', 1)[0])
