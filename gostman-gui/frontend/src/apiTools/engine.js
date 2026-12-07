const PROXY_PATH = "/api/proxy"

export async function askEngine(query, payload) {
  const response = await fetch(`${PROXY_PATH}?${query}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
  const contentType = response.headers.get("content-type") || ""
  if (!response.ok || !contentType.includes("application/json")) throw new Error(`Gostman's engine could not be reached (status ${response.status}). Try again in a moment.`)
  const result = await response.json()
  if (result.error) throw new Error(result.error)
  return result
}
