const BYTE_ORDER_MARK = '\uFEFF'

export const withoutBom = (text) => (text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text)
