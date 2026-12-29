export function createNewestRequest() {
  let newest = 0
  return function begin() {
    newest += 1
    const request = newest
    return () => request === newest
  }
}
