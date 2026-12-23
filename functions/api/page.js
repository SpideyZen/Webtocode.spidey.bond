import { origin, key } from '../../public/js/config.js'

// All fetches go through the public Cloudflare fetch service. No client
// request headers, credentials or arbitrary methods are forwarded.
function address(raw) {
  const u = new URL(raw)
  if (
    u.protocol !== 'https:' ||
    u.username ||
    u.password ||
    u.port ||
    u.href.length > 2048 ||
    !/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(u.hostname) ||
    /(?:^|\.)(localhost|local|home|lan|invalid|internal|test|onion|arpa|localdomain)$/.test(u.hostname) ||
    /(?:^|\/)(?:log[-_]?in|sign[-_]?in|oauth|password|wp-admin|checkout|auth|logout)(?:[./_-]|$)/i.test(
      u.pathname,
    ) ||
    /(?:token|password|session|api[_-]?key|signature|secret|auth)=/i.test(u.search)
  )
    throw Error('Use a public HTTPS page without sign-in or private parameters.')
  u.hash = ''
  return u
}

function publicIPv4(value) {
  const [a, b, c] = value.split('.').map(Number)
  return (
    /^\d+\.\d+\.\d+\.\d+$/.test(value) &&
    !(
      [0, 10, 127].includes(a) ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) ||
      (a === 198 && (b === 18 || b === 19 || b === 51)) ||
      (a === 203 && b === 0 && c === 113)
    )
  )
}

async function checkHost(host) {
  const result = await fetch('https://cloudflare-dns.com/dns-query?type=A&name=' + encodeURIComponent(host), {
    headers: { accept: 'application/dns-json' },
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
  })
  if (!result.ok) throw Error('DNS lookup failed.')
  const v4 = (await result.json()).Answer?.filter((a) => a.type === 1)
  if (!v4?.length || !v4.every((a) => publicIPv4(a.data))) throw Error('No public address found.')
}

async function read(response, limit) {
  const reader = response.body.getReader(),
    decoder = new TextDecoder()
  let size = 0,
    result = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return result + decoder.decode()
    size += value.length
    if (size > limit) {
      await reader.cancel()
      throw Error('This page is too large. Try a smaller page.')
    }
    result += decoder.decode(value, { stream: true })
  }
}

// A pasted ID can contain line breaks or invisible characters on mobile.
// Keep credentials separate from the small, public list of setup issues.
function browserSettings(env) {
  const clean = (value) => (typeof value === 'string' ? value.trim() : '')
  const accountId = clean(env?.BROWSER_RUN_ACCOUNT_ID)
    .replace(/[\s\u200b-\u200d\u2060]/gu, '')
    .toLowerCase()
  const token = clean(env?.BROWSER_RUN_TOKEN).replace(/^Bearer[ \t]+/i, '')
  const issues = []
  if (!accountId) issues.push('account_id_missing')
  else if (!/^[a-f0-9]{32}$/.test(accountId)) issues.push('account_id_invalid')
  if (!token) issues.push('token_missing')
  else if (
    !/^[A-Za-z0-9._~+/-]+=*$/.test(token) ||
    (/^[0-9a-f]{32}$/i.test(token) && token.toLowerCase() === accountId)
  )
    issues.push('token_invalid')
  return { accountId, token, issues }
}

export function onRequestGet({ env, request }) {
  const { issues } = browserSettings(env)
  // This checks local configuration only. It never consumes Browser Run quota.
  const status = { browser: issues.length === 0 }
  if (new URL(request.url).searchParams.get('setup') === '1') status.issues = issues
  return Response.json(status, { headers: { 'Cache-Control': 'no-store' } })
}

// Runs only in the operator's isolated Browser Run account. Never forward a
// user's cookies, access token, request headers or custom browser commands.
async function renderedPage({ accountId, token }, page) {
  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' + accountId + '/browser-run/content'
  const response = await fetch(endpoint, {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(24000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: page.url,
      gotoOptions: { waitUntil: 'networkidle2', timeout: 18000 },
      rejectResourceTypes: ['media', 'websocket'],
      viewport: { width: 1440, height: 900 },
    }),
  })
  if (response.status === 401 || response.status === 403)
    throw Error(
      'Browser Run access denied. Check the account ID and Browser Run Edit permission for this token.',
    )
  if (response.status === 429)
    throw Error('Browser busy or daily quota reached. Try a saved MHTML file instead.')
  if (!response.ok)
    throw Error('Browser rendering failed. Try a saved MHTML file or switch off JavaScript rendering.')
  const data = JSON.parse(await read(response, 3600000))
  if (
    !data.success ||
    typeof data.result !== 'string' ||
    data.result.length > 1800000 ||
    data.meta?.status >= 400
  )
    throw Error('Browser could not render this page.')
  const dest = address(data.meta?.finalUrl || page.url)
  if (dest.origin !== new URL(page.url).origin)
    throw Error('Browser redirected to another site. Use the destination URL.')
  page.url = dest.href
  return data.result
}

export async function onRequestPost({ request, env }) {
  const fail = (error, status = 422) =>
    Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })
  if (
    request.headers.get('origin') !== new URL(request.url).origin ||
    !request.headers.get('content-type')?.startsWith('application/json') ||
    Number(request.headers.get('content-length')) > 5000
  )
    return fail('Invalid request.', 400)
  const token = request.headers.get('authorization') || ''
  if (!/^Bearer [\w.-]+$/.test(token)) return fail('Sign in to build a public page.', 401)
  try {
    const user = await fetch(origin + '/auth/v1/user', {
      headers: { apikey: key, Authorization: token },
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    })
    if (!user.ok || !(await user.json()).id) return fail('Sign in again to build a page.', 401)
    const { url, render = false } = JSON.parse(await read(request, 5000))
    if (typeof render !== 'boolean') return fail('Invalid render option.', 400)
    const browser = render ? browserSettings(env) : null
    if (browser?.issues.length)
      return fail('JavaScript rendering is not configured. Open a saved Chrome archive instead.', 503)
    const hosts = new Map()
    async function get(raw, css = false) {
      let u = address(raw)
      for (let i = 0; i < 4; i++) {
        if (!hosts.has(u.hostname)) hosts.set(u.hostname, checkHost(u.hostname))
        await hosts.get(u.hostname)
        const res = await fetch(u.href, {
          redirect: 'manual',
          headers: {
            Accept: css ? 'text/css' : 'text/html',
            'User-Agent': 'WebToCode/1.0 (+https://webtocode.spidey.bond/)',
          },
          signal: AbortSignal.timeout(11500),
        })
        if (res.status >= 300 && res.status < 400 && res.headers.has('location')) {
          await res.body?.cancel()
          u = address(new URL(res.headers.get('location'), u).href)
          continue
        }
        if (
          !res.ok ||
          !res.headers
            .get('content-type')
            ?.toLowerCase()
            .startsWith(css ? 'text/css' : 'text/html')
        ) {
          await res.body?.cancel()
          throw Error('The site did not return a public page. Try another URL.')
        }
        return { response: res, url: u.href }
      }
      throw Error('Too many redirects.')
    }
    const page = await get(url)
    const links = []
    // Limit input before parsing. Only read public stylesheets linked by this document.
    if (render) await page.response.body?.cancel()
    const raw = render ? await renderedPage(browser, page) : await read(page.response, 1800000)
    const trimmed = new HTMLRewriter()
      .on('script, iframe, object, embed, noscript, template, meta[http-equiv]', {
        element(el) {
          el.remove()
        },
      })
      .on('link[href]', {
        element(el) {
          if (links.length < 6 && (el.getAttribute('rel') || '').toLowerCase() === 'stylesheet') {
            try {
              const url = address(new URL(el.getAttribute('href'), page.url).href).href
              if (!links.includes(url)) links.push(url)
            } catch {}
          }
        },
      })
      .transform(new Response(raw, { headers: { 'Content-Type': 'text/html;charset=utf-8' } }))
    const html = await trimmed.text()
    const styles = {}
    let failed = 0
    for (let i = 0; i < links.length; i += 3) {
      await Promise.all(
        links.slice(i, i + 3).map(async (link) => {
          try {
            const r = await get(link, true)
            styles[link] = { url: r.url, text: await read(r.response, 550000) }
          } catch {
            failed++
          }
        }),
      )
    }
    return Response.json(
      { html, url: page.url, styles, failed, rendered: !!render },
      { headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } },
    )
  } catch (e) {
    return fail(
      /^(Browser |Use a public|This page|The site|No public|Too many|DNS lookup)/.test(e.message)
        ? e.message
        : 'Could not open that page. Check the address or try again.',
    )
  }
}
