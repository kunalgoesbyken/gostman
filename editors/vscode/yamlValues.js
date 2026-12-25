const NOT_A_KEY_START = new Set([" ", "\t", "-", "#"]);
const BLOCK_INDICATORS = new Set(["|", ">"]);
const FLOW_OPENERS = new Set(["{", "["]);
const FLOW_CLOSERS = new Set(["}", "]"]);
const DOCUMENT_START = "---";
const BYTE_ORDER_MARK = 0xfeff;

function isYamlFile(name) {
  const lower = name.toLowerCase();
  return lower.endsWith(".yaml") || lower.endsWith(".yml");
}

function closingQuote(text, quote) {
  for (let index = 1; index < text.length; index++) {
    if (quote === '"' && text[index] === "\\") {
      index++;
      continue;
    }
    if (text[index] !== quote) continue;
    if (quote === "'" && text[index + 1] === "'") {
      index++;
      continue;
    }
    return index;
  }
  return text.length;
}

function unquoted(text, end = closingQuote(text, text[0])) {
  const quote = text[0];
  const inner = text.slice(1, end);
  if (quote === "'") return inner.replaceAll("''", "'");
  try {
    return JSON.parse(`"${inner}"`);
  } catch {
    return inner;
  }
}

function scalar(text) {
  if (text === "" || BLOCK_INDICATORS.has(text[0])) return "";
  if (text[0] === '"' || text[0] === "'") return unquoted(text);
  const comment = text.indexOf(" #");
  return (comment < 0 ? text : text.slice(0, comment)).trim();
}

function isQuote(char) {
  return char === '"' || char === "'";
}

function flowRoot(lines) {
  const start = lines.findIndex((line) => {
    const trimmed = line.trim();
    return trimmed !== "" && trimmed[0] !== "#" && trimmed !== DOCUMENT_START;
  });
  return start >= 0 && lines[start].trim()[0] === "{" ? lines.slice(start).join("\n").trim() : "";
}

function flowEntries(text) {
  const entries = [];
  let current = "";
  let depth = 0;
  for (let index = 1; index < text.length; index++) {
    const char = text[index];
    if (isQuote(char)) {
      const end = index + closingQuote(text.slice(index), char);
      current += text.slice(index, end + 1);
      index = end;
    } else if (char === "#" && /\s/.test(text[index - 1])) {
      const lineEnd = text.indexOf("\n", index);
      index = lineEnd < 0 ? text.length : lineEnd;
    } else if (FLOW_CLOSERS.has(char) && depth === 0) {
      break;
    } else if (char === "," && depth === 0) {
      entries.push(current);
      current = "";
    } else {
      depth += FLOW_OPENERS.has(char) ? 1 : FLOW_CLOSERS.has(char) ? -1 : 0;
      current += char;
    }
  }
  entries.push(current);
  return entries;
}

function keyedValue(line, keys, quotedKeyEndsAtColon) {
  const endQuote = isQuote(line[0]) ? closingQuote(line, line[0]) : -1;
  const colon = line.indexOf(":", endQuote + 1);
  if (colon < 1 || (endQuote >= 0 && /[^ \t]/.test(line.slice(endQuote + 1, colon)))) return undefined;
  const key = endQuote >= 0 ? unquoted(line, endQuote) : line.slice(0, colon).trimEnd();
  const rest = line.slice(colon + 1);
  const endsKey = (quotedKeyEndsAtColon && endQuote >= 0) || rest === "" || rest[0] === " " || rest[0] === "\t";
  return endsKey && keys.includes(key) ? [key, scalar(rest.trim())] : undefined;
}

function collect(found, pair) {
  if (pair && !found.has(pair[0])) found.set(pair[0], pair[1]);
}

function readFlowValues(text, keys) {
  const found = new Map();
  for (const entry of flowEntries(text)) collect(found, keyedValue(entry.trim(), keys, true));
  return found;
}

function readValues(text, keys) {
  const body = text.charCodeAt(0) === BYTE_ORDER_MARK ? text.slice(1) : text;
  const lines = body.split("\n");
  const flow = flowRoot(lines);
  return flow ? readFlowValues(flow, keys) : readBlockValues(lines, keys);
}

function readBlockValues(lines, keys) {
  const found = new Map();
  for (const raw of lines) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (line === "" || NOT_A_KEY_START.has(line[0])) continue;
    collect(found, keyedValue(line, keys, false));
  }
  return found;
}

module.exports = { isYamlFile, readValues };
