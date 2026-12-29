import { placeholdersIn } from '../variables/placeholders'

export function isVariableName(name) {
  const placeholder = `{{${name}}}`
  return name === name.trim() && placeholdersIn(placeholder).next().value?.whole === placeholder
}
