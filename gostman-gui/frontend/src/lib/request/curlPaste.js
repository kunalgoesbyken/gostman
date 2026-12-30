import commandWrappers from '../../../../../engine/command_wrappers.json'

const CURL_PROGRAMS = new Set(['curl', 'curl.exe'])
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/
const LOOKUP_OPTIONS = new Set(['-v', '-V'])
const PROMPTS = ['$ ', '% ', '> ']
const BACKSLASH = '\\'
const COMMENT = '#'
const PIECE = /'([^']*)'?|"((?:[^"\\]|\\.)*)"?|\\([\s'"\\])|(\s+)|([^\s'"\\]+|\\)/g

const withoutPrompt = (line) => {
  const trimmed = line.trimStart()
  const prompt = PROMPTS.find((mark) => trimmed.startsWith(mark))
  return prompt ? trimmed.slice(prompt.length).trimStart() : trimmed
}

const programName = (word) => word.slice(Math.max(word.lastIndexOf('/'), word.lastIndexOf(BACKSLASH)) + 1).toLowerCase()

function wordsOf(line) {
  const words = []
  let word = null
  for (const [, single, double, escaped, space, plain] of line.matchAll(PIECE)) {
    if (space === undefined) {
      word = (word ?? '') + (single ?? double?.replace(/\\(["\\])/g, '$1') ?? escaped ?? plain)
    } else if (word !== null) {
      words.push(word)
      word = null
    }
  }
  return word === null ? words : [...words, word]
}

function commandWord(line) {
  let wrapper = ''
  let skipsValue = false
  for (const word of wordsOf(withoutPrompt(line))) {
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

const isCode = (line) => line.trim() !== '' && !line.trimStart().startsWith(COMMENT)

export const isCurlPaste = (text) => startsCurl(text.split('\n').find(isCode) ?? '')
