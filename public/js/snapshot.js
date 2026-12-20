// Chrome stores the rendered DOM and resource parts in a MIME archive.
// Read only the top-level HTML, CSS, fonts and raster images. No scripts or frames.
function unpack(raw) {
  const split = raw.indexOf('\n\n')
  if (split < 0 || split > 32768) throw Error('Invalid Chrome archive header.')
  const headers = Object.create(null)
  for (const line of raw
    .slice(0, split)
    .replace(/\n[ \t]+/g, ' ')
    .split('\n')) {
    const i = line.indexOf(':')
    if (i > 0) headers[line.slice(0, i).toLowerCase()] = line.slice(i + 1).trim()
  }
  return { headers, content: raw.slice(split + 2) }
}
function decode(part) {
  const encoding = part.headers['content-transfer-encoding']
  if (encoding === 'base64')
    return new TextDecoder().decode(Uint8Array.from(atob(part.content), (c) => c.charCodeAt(0)))
  if (encoding !== 'quoted-printable') return part.content
  const raw = part.content
    .replace(/=\n/g, '')
    .replace(/=([\da-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  return new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)))
}
function sourceUrl(raw) {
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null
    u.search = ''
    u.hash = ''
    return u.href
  } catch {
    return null
  }
}
export async function openFile(file) {
  const archive = /\.mht(ml)?$/i.test(file.name) || file.type === 'multipart/related'
  if (file.size > (archive ? 12000000 : 1800000))
    throw Error(archive ? 'Choose a Chrome archive under 12 MB.' : 'Choose an HTML file under 1.8 MB.')
  const raw = await file.text()
  const local = 'https://local.example/' + encodeURIComponent(file.name)
  if (!archive && !/^From: <Saved by Blink>/i.test(raw)) return { url: local, html: raw }
  const { headers, content } = unpack(raw.replace(/\r\n/g, '\n'))
  const boundary = headers['content-type']?.match(/boundary="?([^";\s]{1,140})/i)?.[1]
  if (!boundary) throw Error('Choose a Chrome .mhtml or .mht archive.')
  const styles = Object.create(null),
    assets = new Map()
  let html, url
  const pieces = ('\n' + content).split('\n--' + boundary, 404)
  if (pieces.length > 403) throw Error('This archive has too many resources.')
  for (const chunk of pieces.slice(1)) {
    if (chunk.startsWith('--')) break
    const part = unpack(chunk.trimStart())
    const loc = part.headers['content-location']
    const type = part.headers['content-type']?.split(';')[0].trim().toLowerCase()
    if (type === 'text/html' && html === undefined) {
      html = decode(part)
      url = sourceUrl(headers['snapshot-content-location'] || loc) || local
    } else if (loc && type === 'text/css') {
      styles[loc] = { url: sourceUrl(loc) || url, text: decode(part) }
    } else if (
      loc &&
      /^(image\/(png|jpeg|webp|gif|avif)|font\/woff2?)$/.test(type) &&
      part.headers['content-transfer-encoding'] === 'base64'
    ) {
      const data = part.content.replace(/\s/g, '')
      if (/^[a-z0-9+/]+=*$/i.test(data)) assets.set(loc, 'data:' + type + ';base64,' + data)
    }
  }
  if (!html || html.length > 1800000) throw Error('This archive has no supported HTML page under 1.8 MB.')
  return { url, html, styles, assets }
}
