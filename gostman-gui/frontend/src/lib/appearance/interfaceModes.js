export const INTERFACE_BASIC = 'basic'
export const INTERFACE_FULL = 'full'
export const INTERFACE_MODES = [INTERFACE_BASIC, INTERFACE_FULL]

export const otherInterface = (mode) => (mode === INTERFACE_BASIC ? INTERFACE_FULL : INTERFACE_BASIC)
