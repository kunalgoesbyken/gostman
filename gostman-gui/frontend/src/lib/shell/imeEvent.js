const IME_KEY_CODE = 229

export const isImeEvent = (event) => Boolean((event.nativeEvent ?? event).isComposing) || event.keyCode === IME_KEY_CODE
