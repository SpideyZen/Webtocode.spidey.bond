import { clean } from './vendor.js'

export const sizes = [1920, 1440, 768, 390]
const levels = [0, 0.33, 0.66, 1]
export const pause = () =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
const esc = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const tags =
  'a abbr address article aside b bdi bdo blockquote br button caption cite code col colgroup data dd del details dfn div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hgroup hr i img ins kbd li main mark nav ol p pre q s samp section small span strong sub summary sup table tbody td tfoot th thead time tr u ul var wbr picture source label input textarea select option form fieldset legend svg path circle rect line g ellipse polyline polygon defs stop linearGradient radialGradient clipPath use title'
    .toLowerCase()
    .split(' ')
const attrs =
  'alt class id href src width height dir lang open role title style value placeholder type colspan rowspan viewbox d fill stroke stroke-linecap stroke-linejoin stroke-width cx cy x y x1 y1 x2 y2 rx ry r points offset stop-color stop-opacity transform opacity clip-path fill-rule fill-opacity stroke-opacity preserveaspectratio gradientunits gradienttransform'.split(
    ' ',
  )
function safeUrl(raw, base, image = false) {
  if (!raw) return ''
  if (image && /^data:font\/woff2?;base64,[a-z0-9+/=]+$/i.test(raw)) return raw
  if (image && /^data:image\/(png|jpeg|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(raw)) return raw
  try {
    const url = new URL(raw, base)
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      !/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(url.hostname) ||
      /\.(local|internal|localhost|lan|test|invalid)$/.test(url.hostname)
    )
      return ''
    return url.href
  } catch {
    return ''
  }
}
function resource(raw, base, assets) {
  if (!assets || /^data:/i.test(raw)) return safeUrl(raw, base, true)
  try {
    const embedded = assets.get(raw) || assets.get(new URL(raw, base).href)
    if (!embedded) return ''
    assets.budget -= embedded.length
    if (assets.budget < 0) throw new RangeError('Large archive')
    return embedded
  } catch (e) {
    if (e instanceof RangeError) throw Error('This archive has too many repeated assets. Try a smaller page.')
    return ''
  }
}
function cssUrls(text, url, assets) {
  return text
    .replace(/@import[^;{}]*(?:;|$)/gi, '')
    .replace(/<\/style/gi, '<\\/style')
    .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (_, q, src) => {
      const target = src.startsWith('#') ? src : resource(src, url, assets)
      return 'url("' + target.replace(/["\\\n\r]/g, '') + '")'
    })
}
function scrub(markup, base, source = false, assets) {
  const template = document.createElement('template')
  template.innerHTML = markup
  const fragment = template.content
  if (source && fragment.querySelector('input[type=password]'))
    throw Error('This page requires sign-in. Choose a public page without a login form.')
  const bodyAttrs = markup.match(/<body\b[^>]*>/i)?.[0]
  const head = document.createElement('template')
  if (bodyAttrs) head.innerHTML = bodyAttrs.replace(/^<body/i, '<div') + '</div>'
  const info = head.content.firstElementChild
  const body = ['id', 'class', 'dir', 'lang', 'style']
    .map((k) => {
      let v = info?.getAttribute(k)
      if (!v) return ''
      return ' ' + k + '="' + esc(k === 'style' ? cssUrls(v, base, assets) : v) + '"'
    })
    .join('')
  const title = (fragment.querySelector('title')?.textContent.trim() || new URL(base).hostname).slice(0, 160)
  const links = new Set()
  for (const el of fragment.querySelectorAll(
    'script,iframe,meta,base,style,link,object,embed,noscript,title,template,video,audio',
  ))
    el.remove()
  for (const img of fragment.querySelectorAll('img')) {
    const lazy =
      img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original')
    if (lazy && safeUrl(lazy, base)) img.setAttribute('src', lazy)
    if (!img.getAttribute('src')) {
      const candidate =
        img.getAttribute('srcset') ||
        img.closest('picture')?.querySelector('source[srcset]')?.getAttribute('srcset')
      if (candidate && !candidate.includes('data:'))
        img.setAttribute('src', candidate.trim().split(/[ ,]/)[0])
    }
  }
  for (const el of fragment.querySelectorAll('form,input,select,textarea,button')) {
    const label = document.createElement(el.localName === 'form' ? 'div' : 'span')
    for (const a of ['class', 'id', 'style'])
      if (el.hasAttribute(a)) label.setAttribute(a, el.getAttribute(a))
    if (el.localName === 'button' || el.localName === 'form') label.append(...el.childNodes)
    else label.textContent = el.getAttribute('placeholder') || ''
    el.replaceWith(label)
  }
  const safe = clean.sanitize(template.innerHTML, {
    ALLOWED_TAGS: tags,
    ALLOWED_ATTR: attrs,
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: ['form', 'input', 'select', 'textarea', 'button'],
  })
  for (const el of safe.querySelectorAll('*')) {
    if (el.hasAttribute('style')) el.setAttribute('style', cssUrls(el.getAttribute('style'), base, assets))
    if (el.hasAttribute('src')) {
      const v = resource(el.getAttribute('src'), base, assets)
      if (v) el.setAttribute('src', v)
      else el.removeAttribute('src')
    }
    if (el.hasAttribute('href')) {
      const ref = el.getAttribute('href')
      el.removeAttribute('href')
      if (el.localName === 'use' && /^#[\w-]+$/.test(ref)) el.setAttribute('href', ref)
      if (el.localName === 'a' && source) {
        const dest = safeUrl(ref, base)
        if (dest) {
          const target = new URL(dest)
          target.hash = ''
          if (
            target.origin === new URL(base).origin &&
            !target.search &&
            target.href !== base &&
            !/\.(zip|css|js|pdf|jpg|png|webp|svg|mp4)$/i.test(target.pathname)
          )
            links.add(target.href)
          el.setAttribute('href', dest)
        }
      }
    }
  }
  const holder = document.createElement('div')
  holder.append(safe)
  return { markup: holder.innerHTML, body, title, links: [...links].slice(0, 50) }
}

export function parsePage({ html, styles = {}, url, failed = 0, assets, rendered = false }) {
  if (assets) assets.budget = 16000000
  const wrapper = document.createElement('template')
  wrapper.innerHTML = html
  const css = [...wrapper.content.querySelectorAll('style,link[rel~=stylesheet]')]
    .map((el) => {
      if (el.localName === 'style') return cssUrls(el.textContent, url, assets)
      const href = el.getAttribute('href')
      const file = (assets && styles[href]) || styles[safeUrl(href, url)]
      if (!file && assets) failed++
      const text = file ? cssUrls(file.text, file.url || url, assets) : ''
      const media = el.getAttribute('media')
      return media && !/[{}<>]/.test(media) ? '@media ' + media + ' {\n' + text + '\n}' : text
    })
    .join('\n')
  const original = scrub(html, url, true, assets)
  return { ...original, css, url, failed, rendered, archive: !!assets }
}

const csp =
  "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src https: data:; font-src https: data:; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; connect-src 'none'"
export function doc(page, rebuilt = false) {
  let { markup, body } = rebuilt ? scrub(page.html, page.url) : page
  const css = rebuilt ? cssUrls(page.code, page.url) : page.css
  return (
    '<!doctype html><html><head><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="' +
    csp +
    '"><meta name="referrer" content="no-referrer"><style>' +
    css +
    '</style><style>*{animation:none!important;transition:none!important;scroll-behavior:auto!important;scrollbar-width:none!important}a,button{pointer-events:none!important}::-webkit-scrollbar{display:none}</style></head><body' +
    body +
    '>' +
    markup +
    '</body></html>'
  )
}

export function mount(iframe, html, width = 1440, height = Math.round(width * 0.625)) {
  iframe.setAttribute('sandbox', 'allow-same-origin')
  iframe.setAttribute('referrerpolicy', 'no-referrer')
  iframe.width = width
  iframe.height = height
  iframe.style.width = width + 'px'
  iframe.style.height = height + 'px'
  iframe.srcdoc = html
}
const attrsToDrop = ['style', 'class', 'value', 'role']
const properties = (
  'display position z-index box-sizing top right bottom left float clear visibility overflow-x overflow-y isolation opacity ' +
  'width min-width max-width height min-height max-height aspect-ratio margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left ' +
  'flex-direction flex-wrap flex-grow flex-shrink flex-basis justify-content justify-items justify-self align-items align-content align-self column-gap row-gap order grid-template-columns grid-template-rows grid-auto-flow grid-column-start grid-column-end grid-row-start grid-row-end ' +
  'direction color font-family font-size font-weight font-style line-height letter-spacing text-align text-decoration-line text-decoration-color text-decoration-style text-transform text-shadow text-overflow text-indent white-space word-break overflow-wrap vertical-align list-style-type ' +
  'background-color background-image background-size background-clip background-position background-repeat background-attachment border-top border-right border-bottom border-left border-radius box-shadow outline object-position object-fit transform transform-origin filter backdrop-filter mix-blend-mode cursor clip-path fill stroke stroke-width'
).split(' ')
const typed =
  /^(min-|max-)?(width|height)$|^(top|left|bottom|right|grid-template-columns|grid-template-rows|flex-basis|margin-.+|padding-.+|line-height)$/
const inherited = new Set(
  'direction color font-family font-size font-weight font-style line-height letter-spacing text-align text-transform text-shadow text-indent white-space word-break overflow-wrap list-style-type visibility cursor fill stroke stroke-width'.split(
    ' ',
  ),
)
const inlineTags = /^(a|abbr|b|br|code|em|i|label|small|span|strong|svg|sup|sub|time|u|img)$/
const ignored = /^(title|style|script|link|meta|defs|linearGradient|radialGradient|stop|clipPath)$/
function nodes(d) {
  return [d.body, ...d.body.querySelectorAll('*')].filter((el) => !ignored.test(el.localName))
}
function stylesFor(el, pseudo, computed) {
  const c = computed || el.ownerDocument.defaultView.getComputedStyle(el, pseudo)
  const map = pseudo ? null : el.computedStyleMap?.()
  const values = {}
  for (const prop of properties) {
    let v = c.getPropertyValue(prop)
    if (map && typed.test(prop)) {
      try {
        v = map.get(prop)?.toString() || v
      } catch {}
    }
    if (prop === 'transform-origin' && c.transform === 'none') v = ''
    if (prop === 'box-sizing' && el.localName === 'body') v = c.boxSizing
    values[prop] = v
  }
  return values
}
function baseStyles(blank, tag) {
  let el = tag === 'body' ? blank.body : blank.createElement(tag)
  if (el !== blank.body) blank.body.append(el)
  let result = stylesFor(el)
  if (el !== blank.body) el.remove()
  return result
}
function decls(full, base, parent) {
  const out = {}
  for (const key of properties) {
    const v = full[key]
    if (!v || (v === base[key] && (!inherited.has(key) || !parent || v === parent[key]))) continue
    if (inherited.has(key) && parent?.[key] === v && base[key] === base._parent?.[key]) continue
    if (key.startsWith('border-') && v.startsWith('0px none')) continue
    if (key === 'outline' && v.includes('none')) continue
    if (
      (key === 'stroke' || key === 'fill' || key === 'stroke-width') &&
      full.fill === 'rgb(0, 0, 0)' &&
      full.stroke === 'none'
    )
      continue
    out[key] = v
  }
  return out
}
const pseudoTypes = ['::before', '::after']
function decorations(el, full, defaults, blank) {
  if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml') return {}
  const output = {}
  for (const type of pseudoTypes) {
    const computed = el.ownerDocument.defaultView.getComputedStyle(el, type)
    if (!computed.content || computed.content === 'none' || computed.content === 'normal') continue
    const base = (defaults[type] ??= { ...stylesFor(blank.body, type), _parent: defaults.body })
    const props = decls(stylesFor(el, type, computed), base, full)
    output[type] = { content: computed.content, ...props }
  }
  return output
}
function rects(es) {
  return es.map((el) => {
    const r = el.getBoundingClientRect(),
      c = el.ownerDocument.defaultView.getComputedStyle(el)
    return [
      r.left,
      r.top,
      r.width,
      r.height,
      c.color,
      c.backgroundColor,
      c.fontSize,
      c.fontWeight,
      c.display,
      c.borderRadius,
    ]
  })
}
function score(a, b, width) {
  let count = 0,
    sum = 0
  const slices = levels.map(() => [0, 0])
  const viewport = width === 390 ? 844 : width === 768 ? 1024 : width === 1920 ? 1080 : 900
  const height = Math.max(...a.map((r) => r[1] + r[3]), viewport)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i],
      y = b[i]
    if (!x?.[2] && !y?.[2]) continue
    let value = 0
    if (x && y)
      for (let j = 0; j < x.length; j++)
        value +=
          j < 4
            ? 0.15 * Math.max(0, 1 - Math.abs(x[j] - y[j]) / Math.max(20, x[2 + (j % 2)] || width * 0.15))
            : Number(x[j] === y[j]) * (0.4 / 6)
    sum += value
    count++
    if (x)
      levels.forEach((pos, i) => {
        const top = pos * (height - viewport)
        if (x[1] + x[3] >= top && x[1] <= top + viewport) {
          slices[i][0] += value
          slices[i][1]++
        }
      })
  }
  const pct = (s, n) => (n ? Math.min(100, +((s / n) * 100).toFixed(2)) : null)
  return { match: pct(sum, count), scroll: slices.map((s) => pct(...s)) }
}
function formatHTML(root) {
  function line(el, depth) {
    const pad = '  '.repeat(depth),
      tag = el.localName
    if (
      !el.children.length ||
      el.namespaceURI !== 'http://www.w3.org/1999/xhtml' ||
      /^(pre|code|textarea)$/.test(tag) ||
      [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) ||
      [...el.children].some((e) => inlineTags.test(e.localName))
    )
      return pad + el.outerHTML
    const start = el.cloneNode().outerHTML.split('</')[0]
    return (
      pad +
      start +
      '\n' +
      [...el.children].map((child) => line(child, depth + 1)).join('\n') +
      '\n' +
      pad +
      '</' +
      tag +
      '>'
    )
  }
  return line(root, 0)
}
function buildMarkup(page, document, els, rows, faces) {
  const copy = document.body.cloneNode(true)
  const targets = [copy, ...copy.querySelectorAll('*')].filter((el) => !ignored.test(el.localName))
  const groups = new Map(),
    names = new Map()
  const rules = rows.map(() => [])
  function rule(name, r) {
    const pairs = Object.entries(r)
    return pairs.length
      ? '.' + name + ' {\n' + pairs.map(([k, v]) => '  ' + k + ': ' + v + ';').join('\n') + '\n}'
      : ''
  }
  targets.forEach((el, i) => {
    for (const a of attrsToDrop) el.removeAttribute(a)
    const parts = rows.map((row) => row[i])
    const hash = el.localName + JSON.stringify(parts)
    if (!groups.has(hash)) {
      let stem =
        {
          body: 'page',
          a: 'link',
          p: 'text',
          h1: 'title',
          h2: 'heading',
          h3: 'subheading',
          ul: 'list',
          li: 'item',
          img: 'image',
          div: 'block',
          span: 'label',
        }[el.localName] || el.localName.toLowerCase()
      if (el.localName === 'div') stem = { flex: 'row', grid: 'grid' }[parts[0]?.display] || stem
      const n = (names.get(stem) || 0) + 1
      names.set(stem, n)
      const name = stem + (n === 1 ? '' : '-' + n)
      groups.set(hash, name)
      for (const suffix of ['', ...pseudoTypes]) {
        let prev = {}
        parts.forEach((part, idx) => {
          const r = suffix ? part[suffix] || {} : part
          const diff = {}
          for (const k of new Set([...Object.keys(prev), ...Object.keys(r)]))
            if (!k.startsWith('::') && r[k] !== prev[k]) diff[k] = r[k] ?? 'revert'
          if (Object.keys(diff).length) rules[idx].push(rule(name + suffix, diff))
          prev = r
        })
      }
    }
    el.setAttribute('class', groups.get(hash))
  })
  const code = ['/* WebToCode · ' + page.url.replaceAll('*/', '') + ' */', ...faces, ...rules[0]]
  for (let i = 1; i < rows.length; i++)
    if (rules[i].length) {
      code.push(
        '@media (max-width: ' +
          Math.floor((sizes[i - 1] + sizes[i]) / 2) +
          'px) {\n' +
          rules[i].join('\n').replace(/^/gm, '  ') +
          '\n}',
      )
    }
  return {
    html:
      '<!doctype html>\n<html lang="' +
      (/[\u0980-\u09FF]/.test(copy.textContent) ? 'bn' : 'en') +
      '">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>' +
      esc(page.title) +
      '</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n' +
      formatHTML(copy) +
      '\n</html>',
    code: code.join('\n\n') + '\n',
  }
}
async function load(frame, html) {
  mount(frame, html, 1440, 900)
  await Promise.race([new Promise((r) => (frame.onload = r)), new Promise((r) => setTimeout(r, 3200))])
  await pause()
  if (!frame.contentDocument?.body) throw Error('Preview failed to load.')
  await Promise.race([frame.contentDocument.fonts.ready, new Promise((r) => setTimeout(r, 1100))])
}
function frame() {
  const el = document.createElement('iframe')
  el.style.cssText = 'position:fixed;left:-20000px;top:0;border:0;visibility:hidden;pointer-events:none'
  el.setAttribute('aria-hidden', 'true')
  document.body.append(el)
  return el
}
async function size(el, width) {
  el.style.width = width + 'px'
  el.style.height = (width === 390 ? 844 : width === 768 ? 1024 : width === 1920 ? 1080 : 900) + 'px'
  await pause()
}
export async function convert(page, opt, step, signal) {
  const a = frame(),
    b = frame(),
    blank = frame()
  try {
    await Promise.all([load(a, doc(page)), load(blank, '<!doctype html><body></body>')])
    const d = a.contentDocument
    const els = nodes(d)
    if (els.length > 3400) throw Error('This page has over 3,400 elements. Pick a smaller page.')
    if (!d.body.textContent.trim() && !d.body.querySelector('img,svg'))
      throw Error(
        'No static content. For a public JavaScript page, try Open file with a saved Chrome .mhtml archive.',
      )
    const defaults = {},
      rows = [],
      original = [],
      widths = opt.fast ? [1440] : sizes
    const faces = [...d.styleSheets].flatMap((s) =>
      [...s.cssRules].filter((r) => r.type === 5).map((r) => r.cssText),
    )
    for (const width of widths) {
      signal.throwIfAborted()
      step(width === widths[0] ? 1 : 3, width)
      await size(a, width)
      const measured = new Map()
      const row = []
      for (let i = 0; i < els.length; i++) {
        const el = els[i],
          tag = el.localName
        if (!defaults[tag])
          defaults[tag] = { ...baseStyles(blank.contentDocument, tag), _parent: defaults.body }
        const full = stylesFor(el)
        measured.set(el, full)
        row.push({
          ...decls(full, defaults[tag], measured.get(el.parentElement)),
          ...decorations(el, full, defaults, blank.contentDocument),
        })
        if (i % 250 === 249) {
          signal.throwIfAborted()
          await pause()
        }
      }
      rows.push(row)
      if (width === widths[0]) step(2, width)
      original.push(rects(els))
    }
    step(4)
    const result = { ...page, ...buildMarkup(page, d, els, rows, [...new Set(faces)]), scores: [] }
    delete result.links
    await load(b, doc(result, true))
    for (const [index, width] of widths.entries()) {
      step(5, width)
      signal.throwIfAborted()
      await size(b, width)
      result.scores.push({ width, ...score(original[index], rects(nodes(b.contentDocument)), width) })
    }
    return result
  } finally {
    a.remove()
    b.remove()
    blank.remove()
  }
}
