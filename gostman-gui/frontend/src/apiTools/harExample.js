const API = "https://api.example.com"
const SHOP = "https://shop.example.com"
const TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"
const SESSION = "7f3a9c2e1b4d8f60a5c7e92b4d1f3a68"
const API_KEY = "k9Zr3Tq7LmW2xVb8NcY4pHd6"

const pairs = (list) => Object.entries(list).map(([name, value]) => ({ name, value }))

const queryOf = (url) => [...new URL(url).searchParams].map(([name, value]) => ({ name, value }))

const timings = (wait, receive = 2) => ({ blocked: 1, dns: 6, connect: 18, ssl: 12, send: 0.4, wait, receive })

function entry({ at, method = "GET", url, requestHeaders = {}, cookies = [], postData, status = 200, statusText = "OK", responseHeaders = {}, setCookies = [], mimeType, text, size, time, redirectURL = "" }) {
  const body = text ?? ""
  return {
    startedDateTime: `2026-12-01T10:15:${at}Z`,
    time,
    request: {
      method,
      url,
      httpVersion: "HTTP/2.0",
      cookies: cookies.map(([name, value]) => ({ name, value })),
      headers: pairs({ ":authority": new URL(url).host, ":method": method, ...requestHeaders }),
      queryString: queryOf(url),
      ...(postData && { postData }),
      headersSize: -1,
      bodySize: postData ? postData.text.length : 0,
    },
    response: {
      status,
      statusText,
      httpVersion: "HTTP/2.0",
      cookies: setCookies.map(([name, value]) => ({ name, value, path: "/", httpOnly: true, secure: true })),
      headers: [...pairs({ "content-type": mimeType, ...responseHeaders }), ...setCookies.map(([name, value]) => ({ name: "set-cookie", value: `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax` }))],
      content: { size: size ?? body.length, mimeType, ...(body && { text: body }) },
      redirectURL,
      headersSize: -1,
      bodySize: size ?? body.length,
    },
    cache: {},
    timings: timings(time - 40),
  }
}

const page = '<!doctype html><html><head><title>Shop</title><link rel="stylesheet" href="/assets/app.css"></head><body><h1>Tees</h1><script>window.csrf="c41d9e07b2a85f36"</script></body></html>'

const orders = JSON.stringify({ orders: [{ id: 4821, sku: "tee-black-m", quantity: 2, status: "open" }], customer: { email: "sam@example.com" } })

const created = JSON.stringify({ id: 4822, sku: "tee-black-m", quantity: 2, status: "created" })

const login = JSON.stringify({ access_token: TOKEN, token_type: "Bearer", expires_in: 3600, refresh_token: "rt_5d2c8b7a1f4e9036b2a8c7d1e5f40932" })

export const HAR_EXAMPLE = {
  log: {
    version: "1.2",
    creator: { name: "Gostman example", version: "1.0" },
    pages: [{ startedDateTime: "2026-12-01T10:15:00.000Z", id: "page_1", title: `${SHOP}/`, pageTimings: {} }],
    entries: [
      entry({ at: "00.100", url: `${SHOP}/`, requestHeaders: { accept: "text/html", cookie: `sid=${SESSION}; theme=dark` }, cookies: [["sid", SESSION], ["theme", "dark"]], setCookies: [["csrf_cookie", "c41d9e07b2a85f36"]], mimeType: "text/html; charset=utf-8", text: page, time: 182 }),
      entry({ at: "00.320", url: `${SHOP}/assets/app.css`, mimeType: "text/css", text: "body{font:16px/1.4 system-ui}", time: 41, size: 18420 }),
      entry({ at: "00.350", url: `${SHOP}/img/logo.png`, mimeType: "image/png", time: 66, size: 9320 }),
      entry({ at: "00.600", method: "POST", url: `${API}/v1/auth/token`, requestHeaders: { "content-type": "application/x-www-form-urlencoded" }, postData: { mimeType: "application/x-www-form-urlencoded", params: pairs({ grant_type: "password", username: "sam@example.com", password: "correct-horse-battery" }), text: "grant_type=password&username=sam%40example.com&password=correct-horse-battery" }, mimeType: "application/json", text: login, time: 240 }),
      entry({ at: "00.900", url: `${API}/v1/orders?status=open&api_key=${API_KEY}`, requestHeaders: { accept: "application/json", authorization: `Bearer ${TOKEN}`, cookie: `sid=${SESSION}` }, cookies: [["sid", SESSION]], mimeType: "application/json", text: orders, time: 128 }),
      entry({ at: "01.200", method: "POST", url: `${API}/v1/orders`, requestHeaders: { accept: "application/json", authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, postData: { mimeType: "application/json", text: '{"sku":"tee-black-m","quantity":2,"card_token":"tok_4f9a1c7e2b8d3056"}' }, status: 201, statusText: "Created", mimeType: "application/json", text: created, time: 310 }),
      entry({ at: "01.700", url: `${API}/v1/orders/9999`, requestHeaders: { accept: "application/json", authorization: `Bearer ${TOKEN}` }, status: 404, statusText: "Not Found", mimeType: "application/json", text: '{"error":"order_not_found"}', time: 74 }),
      entry({ at: "02.000", url: `${SHOP}/old-cart`, status: 301, statusText: "Moved Permanently", responseHeaders: { location: "/cart" }, mimeType: "text/html", redirectURL: `${SHOP}/cart`, time: 38, size: 0 }),
    ],
  },
}
