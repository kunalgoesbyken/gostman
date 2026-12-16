export function withoutFragment() {
  const { pathname, search } = window.location
  window.history.replaceState(window.history.state, '', `${pathname}${search}`)
}

export function watchFragment(capture) {
  capture()
  window.addEventListener('hashchange', capture)
}
