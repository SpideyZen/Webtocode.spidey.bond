import { breakpoints, effects, reconstruct, sampleWidths } from './rebuild.js'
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
  'hidden tabindex alt class id href src width height dir lang open role title style value placeholder type colspan rowspan viewbox d fill stroke stroke-linecap stroke-linejoin stroke-width cx cy x y x1 y1 x2 y2 rx ry r points offset stop-color stop-opacity transform opacity clip-path fill-rule fill-opacity stroke-opacity preserveaspectratio gradientunits gradienttransform'.split(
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
  function containerAttrs(bodyAttrs) {
    const head = document.createElement('template')
    if (bodyAttrs) head.innerHTML = bodyAttrs.replace(/^<(?:body|html)/i, '<div') + '</div>'
    const info = head.content.firstElementChild
    return ['id', 'class', 'dir', 'lang', 'style']
      .map((k) => {
        let v = info?.getAttribute(k)
        if (!v) return ''
        return ' ' + k + '="' + esc(k === 'style' ? cssUrls(v, base, assets) : v) + '"'
      })
      .join('')
  }
  const body = containerAttrs(markup.match(/<body\b[^>]*>/i)?.[0])
  const root = containerAttrs(markup.match(/<html\b[^>]*>/i)?.[0])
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
  // Normalize declarative controls before dropping all source data attributes.
  if (source)
    for (const el of fragment.querySelectorAll(
      'button,a[aria-expanded],a[role],a[data-bs-toggle],a[data-toggle],[role=button],[role=tab]',
    )) {
      const mode = el.getAttribute('data-bs-toggle') || el.getAttribute('data-toggle')
      const ref =
        el.getAttribute('data-bs-target') ||
        el.getAttribute('data-target') ||
        el.getAttribute('data-accordion-target') ||
        el.getAttribute('href')
      const id = el.getAttribute('aria-controls') || (/^#[\w-]+$/.test(ref) ? ref.slice(1) : '')
      const panel = id ? fragment.getElementById(id) : null
      if (!panel || panel.contains(el)) continue
      if (mode === 'tab' || mode === 'pill' || el.getAttribute('role') === 'tab') {
        el.setAttribute('role', 'tab')
        if (!el.hasAttribute('aria-selected'))
          el.setAttribute(
            'aria-selected',
            String(el.classList.contains('active') || panel.classList.contains('active')),
          )
      } else if (!el.hasAttribute('aria-expanded')) {
        if (
          !['collapse', 'dropdown'].includes(mode) &&
          !el.hasAttribute('data-accordion-target') &&
          !panel.hidden
        )
          continue
        el.setAttribute('aria-expanded', String(!panel.hidden && panel.classList.contains('show')))
      }
      el.setAttribute('aria-controls', id)
    }
  for (const el of fragment.querySelectorAll('form,input,select,textarea')) {
    const label = document.createElement(el.localName === 'form' ? 'div' : 'span')
    for (const a of ['class', 'id', 'style'])
      if (el.hasAttribute(a)) label.setAttribute(a, el.getAttribute(a))
    if (el.localName === 'form') label.append(...el.childNodes)
    else label.textContent = el.getAttribute('placeholder') || ''
    el.replaceWith(label)
  }
  const safe = clean.sanitize(template.innerHTML, {
    ALLOWED_TAGS: tags,
    ALLOWED_ATTR: attrs,
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: ['form', 'input', 'select', 'textarea'],
  })
  for (const el of safe.querySelectorAll('*')) {
    if (el.localName === 'button') {
      el.setAttribute('type', 'button')
      el.removeAttribute('value')
    }
    if (el.hasAttribute('tabindex') && !/^(-1|0)$/.test(el.getAttribute('tabindex')))
      el.removeAttribute('tabindex')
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
      if (el.localName === 'a' && !source && /^#(?:p\d+-)?part-\d+$/.test(ref)) el.setAttribute('href', ref)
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
  return { markup: holder.innerHTML, root, body, title, links: [...links].slice(0, 50) }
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
export function doc(page, rebuilt = false, play = false) {
  const interactive = rebuilt && play
  let { markup, body, root = '' } = rebuilt ? scrub(page.html, page.url) : page
  const css = rebuilt ? cssUrls(page.code, page.url) : page.css
  return (
    '<!doctype html><html' +
    root +
    '><head><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="' +
    csp +
    '"><meta name="referrer" content="no-referrer"><style>' +
    css +
    '</style><style>' +
    (interactive
      ? ''
      : '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}a,button{pointer-events:none!important}') +
    '*{scrollbar-width:none!important}::-webkit-scrollbar{display:none}</style></head><body' +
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
const properties = (
  'display position z-index box-sizing top right bottom left float clear visibility overflow-x overflow-y isolation opacity ' +
  'width min-width max-width height min-height max-height aspect-ratio margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left ' +
  'flex-direction flex-wrap flex-grow flex-shrink flex-basis justify-content justify-items justify-self align-items align-content align-self column-gap row-gap order grid-template-columns grid-template-rows grid-auto-flow grid-auto-columns grid-auto-rows grid-template-areas grid-column-start grid-column-end grid-row-start grid-row-end ' +
  'direction color font-family font-size font-weight font-style line-height letter-spacing text-align text-decoration-line text-decoration-color text-decoration-style text-transform text-shadow text-overflow text-underline-offset text-decoration-thickness text-wrap-style color-scheme font-synthesis font-feature-settings -webkit-font-smoothing font-stretch font-variant-numeric font-kerning tab-size text-indent white-space word-break overflow-wrap vertical-align list-style-type ' +
  'background-color background-image background-size background-clip background-position background-repeat background-attachment border-top border-right border-bottom border-left border-radius box-shadow outline object-position object-fit transform transform-origin filter backdrop-filter mix-blend-mode cursor clip-path translate rotate scale perspective transform-style transform-box will-change container-type mask-image mask-position mask-size mask-repeat mask-mode mask-composite backface-visibility writing-mode list-style-position table-layout border-collapse border-spacing caption-side -webkit-line-clamp -webkit-box-orient -webkit-text-fill-color -webkit-text-stroke-width fill stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset vector-effect'
).split(' ')
const typed =
  /^(min-|max-)?(width|height)$|^(top|left|bottom|right|grid-template-columns|grid-template-rows|flex-basis|margin-.+|padding-.+|line-height)$/
const inherited = new Set(
  'color-scheme font-synthesis font-feature-settings -webkit-font-smoothing direction color font-family font-size font-weight font-style line-height letter-spacing text-align text-transform text-shadow text-indent white-space word-break overflow-wrap list-style-type visibility cursor fill stroke stroke-width'.split(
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
function baseStyles(blank, tag, namespace) {
  const el = tag === 'body' ? blank.body : blank.createElementNS(namespace, tag)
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
    if (key.startsWith('border-') && v.startsWith('0px none') && base[key]?.startsWith('0px none')) continue
    if (key === 'outline' && v.includes('none')) continue
    if ((key === 'text-decoration-color' || key === '-webkit-text-fill-color') && v === full.color) continue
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
    // CSSOM can return used pixel widths for pseudo-elements even when
    // they stretch between opposite edges. Keep those boxes responsive.
    if (computed.position === 'absolute' && full.position !== 'static') {
      const fits = (length, size, sides) => {
        if (!length?.endsWith('px') || !size) return false
        let extent = parseFloat(length)
        for (const side of sides) {
          extent += parseFloat(computed.getPropertyValue('margin-' + side)) || 0
          if (computed.boxSizing === 'content-box') {
            extent += parseFloat(computed.getPropertyValue('padding-' + side)) || 0
            extent += parseFloat(computed.getPropertyValue('border-' + side + '-width')) || 0
          }
        }
        return Math.abs(extent - size) < 0.6
      }
      if (
        computed.left === '0px' &&
        computed.right === '0px' &&
        fits(computed.width, el.clientWidth, ['left', 'right'])
      )
        delete props.width
      if (
        computed.top === '0px' &&
        computed.bottom === '0px' &&
        fits(computed.height, el.clientHeight, ['top', 'bottom'])
      )
        delete props.height
    }
    if (computed.pointerEvents === 'none') props['pointer-events'] = 'none'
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
  const viewport = heightFor(width)
  const height = Math.max(...a.map((r) => (r ? r[1] + r[3] : 0)), viewport)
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
// Compare the rendered output with the reference. Each trial is scoped to
// one responsive range, and discarded if it moves the layout farther away.
const repairProps = [
  'font-size font-family font-weight font-style line-height letter-spacing white-space word-break text-transform text-align color background-color border-radius display',
  'box-sizing width height min-width max-width min-height max-height padding-top padding-right padding-bottom padding-left margin-top margin-right margin-bottom margin-left row-gap column-gap flex-shrink flex-grow align-items align-self justify-content vertical-align',
].map((s) => s.split(' '))
function locationSelector(el, counts) {
  const path = []
  for (let node = el; node && node.localName !== 'html'; node = node.parentElement) {
    const cls = node.getAttribute('class')
    if (!cls || !/^[a-z][a-z0-9-]*$/.test(cls)) return ''
    const unique = counts.get(cls) === 1
    path.unshift(
      '.' + cls + (unique ? '' : ':nth-child(' + ([...node.parentElement.children].indexOf(node) + 1) + ')'),
    )
    if (unique) break
    if (path.length > 7) return ''
  }
  return path.join(' > ')
}
function repairRules(src, dst, reference, actual, keys) {
  const counts = new Map(),
    rules = new Map()
  for (const el of dst) {
    const cls = el.getAttribute('class')
    counts.set(cls, (counts.get(cls) || 0) + 1)
  }
  let count = 0
  for (let i = 0; i < dst.length && count < 64; i++) {
    const a = reference[i],
      b = actual[i]
    if (!a[2] && !b[2]) continue
    if (!a.some((v, j) => (j < 4 ? Math.abs(v - b[j]) > 0.5 : v !== b[j]))) continue
    const el = dst[i]
    if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml') continue
    const original = src[i].ownerDocument.defaultView.getComputedStyle(src[i])
    const rebuilt = el.ownerDocument.defaultView.getComputedStyle(el)
    const typedSource = src[i].computedStyleMap?.()
    const changes = []
    for (const key of keys) {
      const raw = original.getPropertyValue(key)
      if (raw === rebuilt.getPropertyValue(key)) continue
      let value = raw
      if (typedSource && typed.test(key)) value = typedSource.get(key)?.toString() || raw
      // Never freeze an auto-sized box at its current pixel dimensions.
      if (!typedSource && /width|height/.test(key)) continue
      if (!value || /[;{}<>\\]|url\s*\(/i.test(value) || !CSS.supports(key, value)) continue
      changes.push('  ' + key + ': ' + value + ';')
    }
    if (!changes.length) continue
    const selector = locationSelector(el, counts)
    if (!selector) continue
    const text = changes.join('\n')
    if (!rules.has(text)) rules.set(text, [])
    rules.get(text).push(selector)
    count++
  }
  return {
    count,
    css: [...rules].map(([text, selectors]) => selectors.join(',\n') + ' {\n' + text + '\n}').join('\n'),
  }
}
function fit(result, src, dst, reference, width, cuts, index, signal) {
  let measured = rects(dst)
  let best = score(reference, measured, width)
  const before = best.match
  let adjusted = 0
  if (dst.length !== src.length || !dst.length) return { ...best, before, adjusted }
  const bounds = []
  if (index) bounds.push('(max-width: ' + cuts[index] + 'px)')
  if (cuts[index + 1]) bounds.push('(min-width: ' + (cuts[index + 1] + 1) + 'px)')
  for (const keys of repairProps) {
    if (best.match == null || best.match === 100) break
    signal.throwIfAborted()
    const { count, css } = repairRules(src, dst, reference, measured, keys)
    if (!count) continue
    const rule = bounds.length
      ? '@media ' + bounds.join(' and ') + ' {\n' + css.replace(/^/gm, '  ') + '\n}'
      : css
    const doc = dst[0].ownerDocument
    const trial = doc.createElement('style')
    trial.textContent = rule
    doc.head.append(trial)
    const after = rects(dst)
    const check = score(reference, after, width)
    if (check.match > best.match && best.scroll.every((v, j) => v == null || check.scroll[j] >= v)) {
      measured = after
      best = check
      adjusted += count
      result.code += '\n/* Measured adjustments */\n' + rule + '\n'
    } else trial.remove()
  }
  return { ...best, before, adjusted }
}

// Measure elements in the two viewports after scrolling. Sticky and fixed
// elements can occupy different positions from those at document start.
async function scrollScores(src, dst, width, signal) {
  const frames = [src[0], dst[0]].map((el) => el.ownerDocument.defaultView)
  const h = heightFor(width)
  const ends = frames.map((w) => Math.max(0, w.document.documentElement.scrollHeight - h))
  const out = []
  for (const pos of levels) {
    signal.throwIfAborted()
    if (pos && !ends.some(Boolean)) {
      out.push(out[0])
      continue
    }
    frames.forEach((w, i) => w.scrollTo({ top: Math.round(ends[i] * pos), behavior: 'instant' }))
    if (pos) await new Promise(requestAnimationFrame)
    const a = rects(src),
      b = rects(dst)
    const visible = (r) =>
      r && r[2] > 0 && r[3] > 0 && r[0] < width && r[0] + r[2] > 0 && r[1] < h && r[1] + r[3] > 0
    const x = [],
      y = []
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (visible(a[i]) || visible(b[i])) {
        x.push(a[i])
        y.push(b[i])
      }
    }
    out.push(score(x, y, width).match)
  }
  for (const w of frames) w.scrollTo({ top: 0, behavior: 'instant' })
  return out
}

function formatHTML(root, compact) {
  function line(el, depth) {
    const pad = '  '.repeat(depth),
      tag = el.localName
    if (
      compact.has(el) ||
      !el.children.length ||
      el.namespaceURI !== 'http://www.w3.org/1999/xhtml' ||
      /^(pre|code|textarea)$/.test(tag) ||
      [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) ||
      [...el.children].some((e) => inlineTags.test(e.localName))
    )
      return pad + el.outerHTML
    const start = el.cloneNode(false).outerHTML.split('</')[0]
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
const scalable =
  /^(?:(?:min-|max-)?(?:width|height)|(?:padding|margin)-\w+|(?:column|row)-gap|font-size|letter-spacing|border-radius|top|right|bottom|left)$/
// Perturb the two viewport axes in opposite directions, then verify which
// unit (if any) predicts the second measurement. No source selectors needed.
function measureUnits(frame, els, row, width) {
  const height = heightFor(width),
    dw = 4,
    dh = -17
  frame.style.width = width + dw + 'px'
  frame.style.height = height + dh + 'px'
  try {
    const view = frame.contentWindow
    for (let i = 0; i < els.length; i++) {
      let computed, map
      for (const [key, text] of Object.entries(row[i])) {
        if (!scalable.test(key) || !/^(-?[\d.]+)px$/.test(text)) continue
        const v = parseFloat(text)
        if (!v || !Number.isFinite(v)) continue
        computed ??= view.getComputedStyle(els[i])
        let probe = computed.getPropertyValue(key)
        if (typed.test(key) && els[i].computedStyleMap) {
          map ??= els[i].computedStyleMap()
          probe = map.get(key)?.toString() || probe
        }
        if (!probe.endsWith('px')) continue
        const change = parseFloat(probe) - v
        if (Math.abs(change) < 0.008) continue
        if (Math.abs(change - (dw * v) / width) < 0.003)
          row[i][key] = Number(((100 * v) / width).toFixed(6)) + 'vw'
        else if (Math.abs(change - (dh * v) / height) < 0.003)
          row[i][key] = Number(((100 * v) / height).toFixed(6)) + 'vh'
      }
    }
  } finally {
    frame.style.width = width + 'px'
    frame.style.height = height + 'px'
  }
}
// Recover viewport units only when one linear model predicts every measured
// size. Preserve discrete layouts and CSS percentages from the typed style map.
function fluidSizes(parts, widths) {
  if (widths.length < 3) return
  for (const key of Object.keys(parts[0])) {
    if (!scalable.test(key)) continue
    const values = parts.map((p) => (/^-?[\d.]+px$/.test(p[key]) ? parseFloat(p[key]) : NaN))
    if (values.some((v) => !Number.isFinite(v)) || new Set(values).size < 3) continue
    for (const unit of ['vw', 'vh']) {
      const axis = unit === 'vw' ? widths : widths.map(heightFor)
      const slope = (values[0] - values[1]) / (axis[0] - axis[1])
      const offset = values[0] - slope * axis[0]
      if (
        !Number.isFinite(slope) ||
        Math.abs(slope) > 8 ||
        values.some((v, i) => Math.abs(v - (slope * axis[i] + offset)) > 0.001)
      )
        continue
      const term = Number((slope * 100).toFixed(6)) + unit
      const css =
        Math.abs(offset) < 0.001
          ? term
          : 'calc(' + term + (offset < 0 ? ' - ' : ' + ') + Number(Math.abs(offset).toFixed(4)) + 'px)'
      for (const part of parts) part[key] = css
      break
    }
  }
}
// Read a bounded number of height-dependent visual states. Only selectors
// are used for discovery. The exported values come from a second measurement.
function heightRules(frame, els, entries, widths, cuts, signal) {
  const doc = frame.contentDocument
  const lookup = new Map(entries.map(({ node, i }) => [els[i], node]))
  const counts = new Map()
  for (const { node } of entries) {
    const cls = node.getAttribute('class')
    counts.set(cls, (counts.get(cls) || 0) + 1)
  }
  const overrides = []
  let budget = 3
  for (const sheet of doc.styleSheets)
    for (const media of sheet.cssRules) {
      if (!media.media || !budget) continue
      const query = media.media.mediaText
      const match = query.match(/\((min|max)-height:\s*(\d+)px\)/i)
      if (!match || !/^(\((?:min|max)-(?:width|height):\s*\d+px\)(?: and )?)+$/i.test(query)) continue
      const edge = +match[2]
      if (edge < 240 || edge > 2000) continue
      budget--
      const targets = new Map()
      for (const rule of [...media.cssRules].slice(0, 80)) {
        if (!rule.selectorText || !rule.style || targets.size > 80) continue
        let matches
        try {
          matches = doc.querySelectorAll(rule.selectorText)
        } catch {
          continue
        }
        for (const element of matches) {
          if (targets.size >= 80 || !lookup.has(element)) continue
          const keys = targets.get(element) || new Set()
          for (const prop of rule.style) if (properties.includes(prop)) keys.add(prop)
          if (keys.size) targets.set(element, keys)
        }
      }
      if (!targets.size) continue
      const min = +(query.match(/\(min-width:\s*(\d+)px\)/)?.[1] || 0)
      const max = +(query.match(/\(max-width:\s*(\d+)px\)/)?.[1] || Infinity)
      const below = match[1] === 'max'
      for (const [index, width] of widths.entries()) {
        if (width < min || width > max) continue
        signal.throwIfAborted()
        frame.style.width = width + 'px'
        frame.style.height = heightFor(width) + 'px'
        const normal = doc.defaultView.matchMedia(query).matches
        const alternate = normal ? edge + (below ? 1 : -1) : edge
        const values = [...targets].map(([el, keys]) => ({ el, keys, before: stylesFor(el) }))
        frame.style.height = alternate + 'px'
        const rules = []
        for (const { el, keys, before } of values) {
          const after = stylesFor(el)
          const changes = []
          for (const key of keys)
            if (after[key] && before[key] !== after[key] && !/[;{}<>\\]|url\s*\(/i.test(after[key])) {
              changes.push('    ' + key + ': ' + after[key] + ';')
            }
          const selector = locationSelector(lookup.get(el), counts)
          if (changes.length && selector) rules.push('  ' + selector + ' {\n' + changes.join('\n') + '\n  }')
        }
        if (!rules.length) continue
        const bounds = [
          (normal ? !below : below)
            ? '(max-height: ' + alternate + 'px)'
            : '(min-height: ' + alternate + 'px)',
        ]
        const lo = Math.max(min, cuts[index + 1] != null ? cuts[index + 1] + 1 : 0)
        const hi = Math.min(max, cuts[index] ?? Infinity)
        if (lo) bounds.push('(min-width: ' + lo + 'px)')
        if (Number.isFinite(hi)) bounds.push('(max-width: ' + hi + 'px)')
        overrides.push('@media ' + bounds.join(' and ') + ' {\n' + rules.join('\n') + '\n}')
      }
    }
  return overrides
}

function buildMarkup(page, d, els, rows, faces, widths, bank, prefix, roots, frame, signal) {
  const { root, entries, ref, fragments, controls, landmarks } = reconstruct(page, els, rows, prefix)
  const cuts = breakpoints(d, widths)
  const groups = new Map(),
    names = new Map(),
    compact = new WeakSet()
  const rules = rows.map(() => [])
  function rule(name, r) {
    return (
      '.' +
      name +
      ' {\n' +
      Object.entries(r)
        .map(([k, v]) => '  ' + k + ': ' + ref(v) + ';')
        .join('\n') +
      '\n}'
    )
  }
  function compile(name, parts) {
    for (const suffix of ['', ...pseudoTypes, ':hover', '@motion']) {
      let prev = {}
      parts.forEach((part, idx) => {
        const values = suffix ? part[suffix] || {} : part
        const diff = {}
        for (const k of new Set([...Object.keys(prev), ...Object.keys(values)])) {
          if (!/^[:@]/.test(k) && values[k] !== prev[k]) diff[k] = values[k] ?? 'revert'
        }
        if (Object.keys(diff).length) {
          const motion = suffix === '@motion'
          const block = rule(name + (motion ? '' : suffix), diff)
          rules[idx].push(
            motion
              ? '@media (prefers-reduced-motion: no-preference) {\n' + block.replace(/^/gm, '  ') + '\n}'
              : block,
          )
        }
        prev = values
      })
    }
  }
  const rootName = prefix + 'document'
  fluidSizes(roots, widths)
  compile(rootName, roots)
  for (const { node, i, stem } of entries) {
    const parts = rows.map((row) => row[i])
    fluidSizes(parts, widths)
    if (parts.some((p) => /pre|break-spaces/.test(p['white-space']))) compact.add(node)
    const hash = stem + '|' + node.localName + JSON.stringify(parts)
    if (!groups.has(hash)) {
      const n = (names.get(stem) || 0) + 1
      names.set(stem, n)
      const name = prefix + stem + (n === 1 ? '' : '-' + n)
      groups.set(hash, name)
      compile(name, parts)
    }
    node.setAttribute('class', groups.get(hash))
  }
  const code = ['/* WebToCode · ' + page.url.replaceAll('*/', '') + ' */', ...faces]
  for (const [frames, name] of bank) code.push('@keyframes ' + name + ' {\n' + frames + '\n}')
  code.push(...rules[0])
  for (let i = 1; i < rows.length; i++)
    if (rules[i].length) {
      code.push(
        '@media (max-width: ' + cuts[i] + 'px) {\n' + rules[i].join('\n').replace(/^/gm, '  ') + '\n}',
      )
    }
  if (widths.length > 1) code.push(...heightRules(frame, els, entries, widths, cuts, signal))
  const lang = d.documentElement.lang || root.lang || (/[\u0980-\u09FF]/.test(root.textContent) ? 'bn' : 'en')
  const dir = d.documentElement.dir
  const html =
    '<!doctype html>\n<html class="' +
    rootName +
    '" lang="' +
    esc(lang) +
    '"' +
    (dir ? ' dir="' + esc(dir) + '"' : '') +
    '>\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>' +
    esc(page.title) +
    '</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n' +
    formatHTML(root, compact) +
    '\n</html>'
  return {
    output: { html, code: code.join('\n\n') + '\n', controls, landmarks, animations: bank.size, fragments },
    order: entries.map((e) => e.i),
    cuts,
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
function heightFor(width) {
  return width === 390 ? 844 : width === 768 ? 1024 : width === 1920 ? 1080 : 900
}
async function size(el, width) {
  el.style.width = width + 'px'
  el.style.height = heightFor(width) + 'px'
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
    const defaults = Object.create(null),
      roots = [],
      bank = new Map(),
      prefix = opt.pageNumber > 1 ? 'p' + opt.pageNumber + '-' : '',
      rows = [],
      original = [],
      widths = opt.fast ? [1440] : sampleWidths(d, sizes, els.length),
      needsUnits = !opt.fast && /\d(?:[sdl]?v[wh]|vmin|vmax)\b/i.test(page.css + page.body + page.markup)
    const faces = [...d.styleSheets].flatMap((s) =>
      [...s.cssRules].filter((r) => r.type === 5).map((r) => r.cssText),
    )
    for (const width of widths) {
      signal.throwIfAborted()
      step(width === widths[0] ? 1 : 3, width)
      await size(a, width)
      const measured = new Map()
      const rootStyle = stylesFor(d.documentElement)
      const base = stylesFor(blank.contentDocument.documentElement)
      roots.push(decls(rootStyle, base))
      measured.set(d.documentElement, rootStyle)
      const row = []
      for (let i = 0; i < els.length; i++) {
        const el = els[i],
          tag = el.localName
        if (!defaults[tag])
          defaults[tag] = {
            ...baseStyles(blank.contentDocument, tag, el.namespaceURI),
            _parent: defaults.body,
          }
        const full = stylesFor(el)
        measured.set(el, full)
        row.push({
          ...decls(full, defaults[tag], measured.get(el.parentElement)),
          // Links lose navigation in the inert viewer, but keep their appearance
          // both there and when the exported HTML is opened normally.
          ...(tag === 'a' && el.hasAttribute('href')
            ? { color: full.color, 'text-decoration-line': full['text-decoration-line'] }
            : {}),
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
      effects(d, els, row, bank, prefix)
      if (needsUnits) measureUnits(a, els, row, width)
    }
    step(4)
    const { output, order, cuts } = buildMarkup(
      page,
      d,
      els,
      rows,
      [...new Set(faces)],
      widths,
      bank,
      prefix,
      roots,
      a,
      signal,
    )
    const result = { ...page, ...output, scores: [] }
    delete result.links
    await load(b, doc(result, true))
    for (const [index, width] of widths.entries()) {
      step(5, width)
      signal.throwIfAborted()
      await Promise.all([size(a, width), size(b, width)])
      const source = order.map((i) => original[index][i])
      const targets = nodes(b.contentDocument)
      const originals = order.map((i) => els[i])
      const current = fit(result, originals, targets, source, width, cuts, index, signal)
      if (!sizes.includes(width)) continue
      current.scroll = await scrollScores(originals, targets, width, signal)
      result.scores.push({ width, ...current })
    }
    return result
  } finally {
    a.remove()
    b.remove()
    blank.remove()
  }
}
