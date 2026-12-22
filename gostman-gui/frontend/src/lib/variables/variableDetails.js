import { TYPE_ENUM, TYPE_NONE, VARIABLE_TYPES } from './requestVariables'

const hasText = (value) => typeof value === 'string' && value.trim() !== ''

export const markOf = (meta, name) => (Object.hasOwn(meta, name) ? meta[name] : undefined)

export function detailsOf(mark) {
  const type = VARIABLE_TYPES.includes(mark?.type) ? mark.type : TYPE_NONE
  return {
    ...(hasText(mark?.description) && { description: mark.description }),
    ...(type !== TYPE_NONE && { type }),
    ...(type === TYPE_ENUM && hasText(mark?.choices) && { choices: mark.choices }),
    ...(mark?.required === true && { required: true }),
  }
}
