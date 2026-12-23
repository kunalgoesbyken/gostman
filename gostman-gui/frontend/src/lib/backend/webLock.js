export async function exclusively(name, task) {
  const locks = globalThis.navigator?.locks
  if (!locks) return task()
  let started = false
  try {
    return await locks.request(name, () => {
      started = true
      return task()
    })
  } catch (error) {
    if (started) throw error
    return task()
  }
}
