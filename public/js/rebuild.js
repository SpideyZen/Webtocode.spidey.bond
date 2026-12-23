// Build an independent, inert tree from the measured elements. Keep the
// source-to-output correspondence for comparison, never the source listeners.
const htmlNS = 'http://www.w3.org/1999/xhtml'
const semantics = new Map(
  Object.entries({
    navigation: 'nav',
    main: 'main',
    banner: 'header',
    contentinfo: 'footer',
    complementary: 'aside',
    article: 'article',
    region: 'section',
  }),
)
function classify(el, layout) {
  if (el.localName !== 'div') return el.localName
  const role = semantics.get(el.getAttribute('role'))
  if (role) return role
  if (el.matches('[aria-controls],[hidden],[role]') || el.closest('nav,button,a')) return 'div'
  const children = [...el.children]
  const links = children.filter((e) => e.localName === 'a')
  if (links.length >= 2 && links.length === children.length && !el.closest('article')) return 'nav'
  if (children.some((e) => /^h[1-3]$/.test(e.localName))) {
    const sibling = el.parentElement
    const repeated = sibling && sibling.childElementCount > 1 && /grid|flex/.test(layout.get(sibling))
    if (repeated && !el.querySelector('h1')) return 'article'
    return 'section'
  }
  return 'div'
}
const labels = new Map([
  ['body', 'page'],
  ['a', 'link'],
  ['p', 'text'],
  ['h1', 'title'],
  ['h2', 'heading'],
  ['h3', 'subheading'],
  ['ul', 'list'],
  ['li', 'item'],
  ['img', 'image'],
  ['button', 'action'],
  ['span', 'label'],
])
function label(el, tag, props) {
  if (tag === 'section' && el.querySelector(':scope > h1')) return 'hero'
  if (tag === 'article') return 'card'
  if (tag === 'div') {
    if (props.display?.includes('grid')) return 'grid'
    if (props.display?.includes('flex')) return props['flex-direction']?.includes('column') ? 'stack' : 'row'
    return 'block'
  }
  return labels.get(tag) || tag.toLowerCase()
}

const allowed = new Set(
  'alt src href width height dir lang title open hidden type role tabindex colspan rowspan aria-label aria-controls aria-pressed aria-expanded aria-selected aria-hidden aria-current aria-labelledby aria-describedby aria-haspopup'.split(
    ' ',
  ),
)
const references = new Set(['aria-labelledby', 'aria-controls', 'aria-describedby'])
export function reconstruct(page, els, rows, prefix) {
  const doc = els[0].ownerDocument
  const output = document.implementation.createHTMLDocument('')
  const positions = new Map(els.map((el, i) => [el, i]))
  const layout = new Map(els.map((el, i) => [el, rows[0][i].display || 'block']))
  const ids = new Map(),
    entries = [],
    fragments = []
  let controls = 0,
    landmarks = 0
  for (const el of doc.body.querySelectorAll('[id]')) {
    if (el.id && !ids.has(el.id)) {
      const id = prefix + 'part-' + (ids.size + 1)
      ids.set(el.id, id)
      fragments.push([el.id, id])
    }
  }
  function ref(s) {
    return s.replace(/url\(\s*['"]?#([^\s'")]+)['"]?\s*\)/g, (all, id) =>
      ids.has(id) ? 'url("#' + ids.get(id) + '")' : all,
    )
  }
  function copy(el, container) {
    if (el.nodeType === 3) {
      container.append(output.createTextNode(el.data))
      return
    }
    if (el.nodeType !== 1) return
    const i = positions.get(el)
    const svg = el.namespaceURI !== htmlNS
    // Flatten only layout-neutral wrappers. Preserve text, SVG geometry
    // and any wrapper with a visual, semantic or interaction role.
    if (
      i != null &&
      el.matches('span,div') &&
      !el.id &&
      !el.matches('[role],[aria-label],[aria-controls],[hidden],[lang],[dir]') &&
      rows.every((row) => row[i].display === 'contents' && Object.keys(row[i]).length === 1)
    ) {
      for (const child of el.childNodes) copy(child, container)
      return
    }
    const tag = svg ? el.localName : classify(el, layout)
    if (tag !== el.localName) landmarks++
    const node = output.createElementNS(el.namespaceURI, tag)
    if (el.id && ids.has(el.id) && doc.getElementById(el.id) === el) node.id = ids.get(el.id)
    for (const { name, value } of el.attributes) {
      if (/^(style|id|class|value|on.*)$/i.test(name) || (!svg && !allowed.has(name))) continue
      let v = value
      if (references.has(name))
        v = value
          .trim()
          .split(/\s+/)
          .map((k) => ids.get(k))
          .filter(Boolean)
          .join(' ')
      if (name === 'href') {
        if (value[0] === '#') v = ids.has(value.slice(1)) ? '#' + ids.get(value.slice(1)) : ''
        else if (value.startsWith(page.url + '#') && ids.has(value.slice(page.url.length + 1)))
          v = '#' + ids.get(value.slice(page.url.length + 1))
      }
      if (name === 'tabindex' && !/^(-1|0)$/.test(v)) continue
      if (v || name === 'open' || name === 'hidden' || name === 'alt')
        node.setAttribute(name, svg ? ref(v) : v)
    }
    if (tag === 'button') node.setAttribute('type', 'button')
    if (
      tag === 'a' &&
      node.hasAttribute('aria-controls') &&
      node.hasAttribute('aria-expanded') &&
      !node.hasAttribute('role')
    )
      node.setAttribute('role', 'button')
    if (
      node.matches('button[aria-controls],[role=tab][aria-controls],[role=button][aria-controls]') &&
      node.getAttribute('aria-controls').split(/\s+/).length === 1 &&
      (node.hasAttribute('aria-expanded') || node.getAttribute('role') === 'tab')
    ) {
      if (tag !== 'button') node.tabIndex = 0
      controls++
    }
    if (i != null) entries.push({ node, i, stem: label(el, tag, rows[0][i]) })
    container.append(node)
    for (const child of el.childNodes) copy(child, node)
  }
  const tree = output.createDocumentFragment()
  copy(doc.body, tree)
  return { root: tree.firstElementChild, entries, ref, fragments, controls, landmarks }
}

// Use the observed media boundaries in each interval. A midpoint is the
// fallback for fluid layouts with no matching width condition.
function boundaries(doc) {
  const candidates = new Map()
  function visit(rules) {
    for (const rule of rules) {
      if (rule.media) {
        for (const m of rule.media.mediaText.matchAll(
          /\b(max-width|min-width|width)\s*(:|<=|>=|<|>)\s*([\d.]+)(px|rem|em)\b/gi,
        )) {
          const px = Number(m[3]) * (m[4] === 'px' ? 1 : 16)
          const edge = Math.floor(px) - (m[1] === 'min-width' || m[2] === '>=' || m[2] === '<' ? 1 : 0)
          candidates.set(edge, (candidates.get(edge) || 0) + Math.min(20, rule.cssRules.length))
        }
      }
      if (rule.cssRules) visit(rule.cssRules)
    }
  }
  for (const sheet of doc.styleSheets) visit(sheet.cssRules)
  return candidates
}

// Sample other responsive ranges when the four report sizes skip them.
// Bound both memory and work on phones, particularly for long documents.
export function sampleWidths(doc, base, count) {
  const weights = boundaries(doc)
  const points = [319, ...[...weights.keys()].filter((k) => k >= 320 && k < 1920).sort((a, b) => a - b), 1920]
  const ranges = []
  for (let i = 1; i < points.length; i++) {
    const lo = points[i - 1] + 1,
      hi = points[i]
    if (hi - lo < 28 || base.some((w) => w >= lo && w <= hi)) continue
    const priority = (weights.get(hi) || 0) + (weights.get(lo - 1) || 0) + Math.min(hi - lo, 160) / 10
    ranges.push({ width: Math.round((lo + hi) / 2), priority })
  }
  const budget = Math.min(6, Math.max(1, Math.floor(7200 / count)))
  return [
    ...base,
    ...ranges
      .sort((a, b) => b.priority - a.priority)
      .slice(0, budget)
      .map((r) => r.width),
  ].sort((a, b) => b - a)
}

export function breakpoints(doc, widths) {
  const candidates = boundaries(doc)
  return widths.map((w, i) => {
    if (!i) return null
    const mid = Math.floor((widths[i - 1] + w) / 2)
    return (
      [...candidates.keys()]
        .filter((k) => k >= w && k < widths[i - 1])
        .sort((a, b) => candidates.get(b) - candidates.get(a) || Math.abs(a - mid) - Math.abs(b - mid))[0] ??
      mid
    )
  })
}

const animatedProps = new Set(
  'transform opacity translate rotate scale color background-color border-color border-radius box-shadow filter letter-spacing text-decoration-color text-shadow'.split(
    ' ',
  ),
)
function effectValue(key, value, style) {
  if (!animatedProps.has(key) || typeof value !== 'string') return ''
  const v = value.replace(/var\((--[\w-]+)\)/g, (_, name) => style.getPropertyValue(name).trim())
  return v.length < 400 && !/[;{}<>\\]|url\s*\(|var\s*\(/i.test(v) && CSS.supports(key, v) ? v : ''
}
export function effects(doc, els, row, bank, prefix) {
  const view = doc.defaultView
  const index = new Map(els.map((el, i) => [el, i]))
  const guard = doc.head.lastElementChild
  const frozen = guard.textContent
  try {
    // Only the inert measurement frame sees the animation timeline.
    guard.textContent = frozen
      .replace('animation:none!important', 'animation-play-state:paused!important')
      .replace('transition:none!important', '')
    const motions = new Map()
    for (const animation of (doc.getAnimations?.() || []).slice(0, 240)) {
      const effect = animation.effect
      const el = effect?.target
      const i = index.get(el)
      if (i == null || !animation.animationName || effect.pseudoElement) continue
      const timing = effect.getTiming()
      if (!Number.isFinite(timing.duration) || timing.duration <= 0) continue
      const style = view.getComputedStyle(el)
      const blocks = []
      const frames = effect.getKeyframes()
      if (frames.length > 60) continue
      for (const keyframe of frames) {
        const pairs = []
        for (const [name, v] of Object.entries(keyframe)) {
          const key = name.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())
          const value = effectValue(key, v, style)
          if (value) pairs.push(key + ': ' + value + ';')
        }
        if (!pairs.length) continue
        if (
          keyframe.easing &&
          keyframe.easing !== 'linear' &&
          CSS.supports('animation-timing-function', keyframe.easing)
        )
          pairs.push('animation-timing-function: ' + keyframe.easing + ';')
        blocks.push(
          '  ' + Number((keyframe.computedOffset * 100).toFixed(3)) + '% { ' + pairs.join(' ') + ' }',
        )
      }
      if (!blocks.length) continue
      const text = blocks.join('\n')
      if (!bank.has(text)) bank.set(text, prefix + 'motion-' + (bank.size + 1))
      const item = [
        bank.get(text),
        timing.duration + 'ms',
        timing.easing,
        timing.delay + 'ms',
        Number.isFinite(timing.iterations) ? timing.iterations : 'infinite',
        timing.direction,
        timing.fill === 'auto' ? 'none' : timing.fill,
      ].join(' ')
      const items = motions.get(i) || []
      items.push(item)
      motions.set(i, items)
    }
    for (const [i, items] of motions) row[i]['@motion'] = { animation: items.join(', ') }

    let checks = 0,
      hits = 0
    function hover(rules) {
      for (const rule of rules) {
        if (checks >= 200 || hits >= 600) return
        if (rule.media && !view.matchMedia(rule.media.mediaText).matches) continue
        if (rule.cssRules?.length) hover(rule.cssRules)
        if (!rule.selectorText?.includes(':hover')) continue
        const keys = [...rule.style].filter((k) => animatedProps.has(k))
        if (!keys.length) continue
        for (const selector of rule.selectorText.split(',')) {
          if (!/:hover\s*$/.test(selector) || selector.length > 240 || ++checks > 200) continue
          let found
          try {
            found = doc.body.querySelectorAll(selector.replace(/:hover\s*$/, '').trim() || '*')
          } catch {
            continue
          }
          for (const el of found) {
            if (++hits > 600) return
            const i = index.get(el)
            if (i == null) continue
            const style = view.getComputedStyle(el)
            for (const key of keys) {
              const value = effectValue(key, rule.style.getPropertyValue(key), style)
              if (value) (row[i][':hover'] ??= {})[key] = value
            }
            if (style.transitionDuration !== '0s' && !/[;{}<>]/.test(style.transition))
              (row[i]['@motion'] ??= {}).transition = style.transition
          }
        }
      }
    }
    for (const sheet of doc.styleSheets) hover(sheet.cssRules)
  } finally {
    guard.textContent = frozen
  }
}

// Shared by Studio and both ZIP formats. This function must be self-contained.
// Resolve only in-page ID references, never event attributes or source scripts.
export function activateControls(root) {
  const doc = root.ownerDocument || root
  const listeners = new AbortController()
  const opts = { signal: listeners.signal }
  const tab = '[role="tab"][aria-controls]'
  const toggle = 'button[aria-expanded][aria-controls],[role="button"][aria-expanded][aria-controls]'
  function panel(button) {
    const target = doc.getElementById(button.getAttribute('aria-controls'))
    if (!target || !root.contains(target) || target.contains(button) || target === root) return null
    return target
  }
  function show(button, open, asTab) {
    const target = panel(button)
    if (!target) return
    button.setAttribute(asTab ? 'aria-selected' : 'aria-expanded', String(open))
    if (asTab) button.tabIndex = open ? 0 : -1
    target.hidden = !open
    if (target.hasAttribute('aria-hidden')) target.setAttribute('aria-hidden', String(!open))
    // A common accordion wraps its panel in a one-row collapsing grid.
    const parent = target.parentElement
    if (parent && parent !== root && parent.childElementCount === 1 && !parent.contains(button)) {
      const style = doc.defaultView.getComputedStyle(parent)
      if (
        style.display === 'grid' &&
        (style.visibility === 'hidden' || style.opacity === '0' || parent.dataset.wtcOpened)
      ) {
        parent.dataset.wtcOpened = 'true'
        parent.style.visibility = open ? 'visible' : 'hidden'
        parent.style.opacity = open ? '1' : '0'
        parent.style.gridTemplateRows = open ? '1fr' : '0fr'
      }
    }
    target.style.removeProperty('display')
    target.style.removeProperty('visibility')
    target.style.removeProperty('opacity')
    if (!open) target.style.setProperty('display', 'none', 'important')
    else {
      const style = doc.defaultView.getComputedStyle(target)
      if (style.display === 'none') target.style.setProperty('display', 'block', 'important')
      if (style.visibility === 'hidden') target.style.setProperty('visibility', 'visible', 'important')
      if (style.opacity === '0') target.style.setProperty('opacity', '1', 'important')
    }
  }
  function group(button) {
    return [...(button.closest('[role=tablist]') || button.parentElement).querySelectorAll(tab)].filter(panel)
  }
  function press(button) {
    if (!button || !panel(button)) return
    if (button.matches(tab)) {
      for (const item of group(button)) show(item, item === button, true)
    } else show(button, button.getAttribute('aria-expanded') !== 'true', false)
  }
  root.addEventListener(
    'click',
    (event) => {
      const button = event.target.closest(tab + ',' + toggle)
      if (!button || !panel(button)) return
      event.preventDefault()
      press(button)
    },
    opts,
  )
  root.addEventListener(
    'keydown',
    (event) => {
      const button = event.target.closest(tab + ',' + toggle)
      if (event.key === 'Escape') {
        for (const open of root.querySelectorAll(toggle)) {
          if (
            open.getAttribute('aria-expanded') === 'true' &&
            (open === button || panel(open)?.contains(event.target))
          ) {
            show(open, false, false)
            open.focus()
            break
          }
        }
      } else if (button?.matches(tab) && ['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
        const tabs = group(button)
        if (!tabs.length) return
        event.preventDefault()
        const delta = event.key === 'ArrowRight' ? 1 : -1
        const index =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? tabs.length - 1
              : (tabs.indexOf(button) + delta + tabs.length) % tabs.length
        press(tabs[index])
        tabs[index].focus()
      } else if (button && button.localName !== 'button' && ['Enter', ' '].includes(event.key)) {
        event.preventDefault()
        press(button)
      }
    },
    opts,
  )
  return () => listeners.abort()
}
