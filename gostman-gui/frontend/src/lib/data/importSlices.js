const SLICE_MS = 25

export const nextTurn = () => new Promise((resolve) => setTimeout(resolve))

export async function mapInSlices(items, change, onSlice) {
  const changed = new Array(items.length)
  let sliceStart = performance.now()
  for (let index = 0; index < items.length; index += 1) {
    changed[index] = change(items[index], index)
    if (performance.now() - sliceStart >= SLICE_MS) {
      onSlice?.(index + 1, items.length)
      await nextTurn()
      sliceStart = performance.now()
    }
  }
  return changed
}
