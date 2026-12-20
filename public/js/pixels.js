import { doc } from './engine.js'

// Rasterize inert, self-contained SVGs in the browser. Do not load a remote
// document or grant a preview script access to the application.
const pixelLimit = 10
const cssURL = /url\(\s*(['"]?)(https:\/\/[^)'"]+)\1\s*\)/gi

async function dataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = reject
    r.readAsDataURL(blob)
  })
}
async function readAsset(url) {
  const u = new URL(url)
  if (u.protocol !== 'https:' || u.username || u.password) throw Error()
  if (u.origin === location.origin && u.pathname.startsWith('/assets/')) {
    const r = await fetch(u, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(5500) })
    if (!r.ok || !/^(image\/|font\/|application\/(octet-stream|font))/.test(r.headers.get('content-type')))
      throw Error()
    const b = await r.blob()
    if (b.size > 2200000) throw Error()
    return dataURL(b)
  }
  // Remote images need CORS permission to become readable pixels.
  if (/\.(woff2?|otf|ttf)([?#]|$)/i.test(u.href)) throw Error()
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.referrerPolicy = 'no-referrer'
  img.src = u.href
  await Promise.race([img.decode(), new Promise((_, reject) => setTimeout(reject, 4000))])
  if (img.naturalWidth * img.naturalHeight > 3000000) throw Error()
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  canvas.getContext('2d').drawImage(img, 0, 0)
  const data = canvas.toDataURL()
  canvas.width = 0
  return data
}

async function prepare(pair) {
  const urls = new Set()
  const styles = []
  const images = []
  for (const d of pair) {
    for (const el of d.querySelectorAll('style,[style]')) {
      const inline = el.localName !== 'style'
      const text = inline ? el.getAttribute('style') : el.textContent
      styles.push({ el, inline, text })
      for (const item of text.matchAll(cssURL)) urls.add(item[2])
    }
    for (const img of d.querySelectorAll('img[src^="https://"]')) {
      const src = img.getAttribute('src')
      images.push({ img, src })
      urls.add(src)
    }
  }
  const map = new Map()
  const jobs = [...urls].slice(0, 28)
  let budget = 8500000,
    output = 22000000
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (jobs.length) {
        const url = jobs.shift()
        try {
          const data = await readAsset(url)
          if (data.length <= budget) {
            budget -= data.length
            map.set(url, data)
          }
        } catch {}
      }
    }),
  )
  function embedded(url) {
    const data = map.get(url) || ''
    output -= data.length
    if (output < 0) throw Error('Page too large for pixel comparison on this device.')
    return data
  }
  for (const { el, inline, text } of styles) {
    const updated = text.replace(cssURL, (_, q, url) => 'url("' + embedded(url) + '")')
    if (inline) el.setAttribute('style', updated)
    else el.textContent = updated
  }
  for (const { img, src } of images) {
    if (map.has(src)) img.setAttribute('src', embedded(src))
    else img.removeAttribute('src')
  }
  return urls.size - map.size
}
async function raster(document, width, height) {
  const markup = new XMLSerializer().serializeToString(document.documentElement)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${markup}</foreignObject></svg>`
  const img = new Image()
  img.src = await dataURL(new Blob([svg], { type: 'image/svg+xml' }))
  await img.decode()
  const canvas = window.document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(img, 0, 0)
  const pixels = ctx.getImageData(0, 0, width, height)
  canvas.width = 0
  return pixels
}
export async function pixelCheck(page, width, height) {
  const pair = [false, true].map((rebuilt) => {
    const parsed = new DOMParser().parseFromString(doc(page, rebuilt), 'text/html')
    for (const el of parsed.querySelectorAll('meta,script,link,iframe')) el.remove()
    return parsed
  })
  const omitted = await prepare(pair)
  const a = await raster(pair[0], width, height)
  const b = await raster(pair[1], width, height)
  const map = new ImageData(width, height)
  let changed = 0
  for (let i = 0; i < a.data.length; i += 4) {
    const diff = Math.max(
      Math.abs(a.data[i] - b.data[i]),
      Math.abs(a.data[i + 1] - b.data[i + 1]),
      Math.abs(a.data[i + 2] - b.data[i + 2]),
    )
    const hit = diff > pixelLimit
    if (hit) changed++
    const tone = Math.round(239 - (a.data[i] + a.data[i + 1] + a.data[i + 2]) / 12)
    map.data[i] = hit ? 228 : tone
    map.data[i + 1] = hit ? 32 : tone
    map.data[i + 2] = hit ? 100 : tone
    map.data[i + 3] = 255
  }
  return { omitted, match: 100 * (1 - changed / (width * height)), changed, images: [map, a, b] }
}

export function connectPixelChecks(scope, page, height) {
  for (const button of scope.querySelectorAll('[data-check]')) {
    button.onclick = async () => {
      if (button.disabled) return
      const output = button.nextElementSibling
      if (output.childNodes.length) {
        output.replaceChildren()
        button.textContent = 'Compare pixels'
        return
      }
      const buttons = scope.querySelectorAll('[data-check]')
      buttons.forEach((b) => (b.disabled = true))
      button.textContent = 'Comparing…'
      const width = Number(button.dataset.check)
      try {
        const result = await pixelCheck(page, width, height(width))
        if (!button.isConnected) return
        output.innerHTML = `<strong>${result.match.toFixed(2)}% pixel match</strong>
       <p>${result.changed.toLocaleString()} changed pixels in the first ${width} × ${height(width)} px. Pink marks differences over ${pixelLimit} levels in any RGB channel. This compares local renders of the saved previews.${result.omitted ? ' ' + result.omitted + ' external assets were unavailable and excluded.' : ''}</p>
       <div role="group" aria-label="Pixel comparison view">${['Changes', 'Original', 'Rebuilt'].map((t, i) => '<button aria-pressed="' + (i === 0) + '">' + t + '</button>').join('')}</div><canvas aria-label="Pixel comparison"></canvas>`
        const canvas = output.querySelector('canvas')
        canvas.width = width
        canvas.height = height(width)
        const controls = output.querySelectorAll('button')
        controls.forEach(
          (b, i) =>
            (b.onclick = () => {
              controls.forEach((item) => item.setAttribute('aria-pressed', item === b))
              canvas.getContext('2d').putImageData(result.images[i], 0, 0)
            }),
        )
        controls[0].click()
        button.textContent = 'Close pixel comparison'
      } catch {
        output.textContent =
          'This browser could not render the comparison. The layout report is still available.'
        button.textContent = 'Dismiss'
      } finally {
        buttons.forEach((b) => (b.disabled = false))
      }
    }
  }
}
