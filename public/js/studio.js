import { $, all, esc, icon, brand, btn, toast, modal, pct, average, copy } from './ui.js'
import { doc, mount, sizes } from './engine.js'
import { download } from './export.js'
import { activateControls } from './rebuild.js'
import { connectPixelChecks } from './pixels.js'

const devices = ['Monitor', 'Laptop', 'Tablet', 'Smartphone']
const height = (width) => (width === 390 ? 844 : width === 768 ? 1024 : width === 1920 ? 1080 : 900)

// The two sandboxed frames share a single, native scrolling surface.
function frames(el, p, width, mode, slider = false, offset = 0, play = false) {
  el.className = 'stage ' + mode + (slider ? ' slider' : '')
  const side = mode === 'split'
  const original = mode !== 'rebuilt',
    rebuilt = mode !== 'original'
  const holder = document.createElement('div')
  holder.className = 'stageContent'
  const list = []
  const scale = () =>
    Math.min(1, el.clientWidth / (side ? width * 2 : width), play ? el.clientHeight / height(width) : 1)
  function resize() {
    const factor = scale()
    holder.style.width = width * factor * (side ? 2 : 1) + 'px'
    const projected = height(width) * factor
    holder.style.height = (el.id === 'canvas' ? Math.min(el.clientHeight, projected) : projected) + 'px'
    for (const f of list) f.style.transform = 'scale(' + factor + ')'
    if (slider) el.style.height = holder.style.height
  }
  const add = (reb) => {
    const f = document.createElement('iframe')
    list.push(f)
    f.title = reb ? 'Rebuilt' : 'Original'
    f.className = reb ? 'second' : 'first'
    f.tabIndex = -1
    f.onload = () => {
      if (offset) f.contentWindow.scrollTo(0, offset)
      if (play && reb) {
        const doc = f.contentDocument
        activateControls(doc)
        doc.addEventListener('click', (event) => {
          const link = event.target.closest('a')
          if (!link) return
          event.preventDefault()
          const href = link.getAttribute('href')
          if (href?.startsWith('#')) doc.getElementById(href.slice(1))?.scrollIntoView()
        })
      }
    }
    holder.append(f)
    if (play) {
      f.style.pointerEvents = 'auto'
      f.tabIndex = 0
    }
    mount(f, doc(p, reb, play), width, height(width))
  }
  el.replaceChildren(holder)
  if (original) add(false)
  if (rebuilt) add(true)
  const events = document.createElement('div')
  events.className = 'scrollCover'
  const scroller = document.createElement('div')
  events.append(scroller)
  if (!play) holder.append(events)
  const observer = new ResizeObserver(() => {
    if (el.isConnected) {
      resize()
      if (!play) syncHeight()
    } else observer.disconnect()
  })
  el._observer?.disconnect()
  el._observer = observer
  observer.observe(el)
  resize()
  if (play) {
    el._scroll = null
    return
  }
  const syncHeight = () => {
    const total = Math.max(
      ...list.map((f) => f.contentDocument?.documentElement?.scrollHeight || 0),
      height(width),
    )
    scroller.style.height = Math.ceil(total * scale()) + 'px'
    syncScroll()
  }
  for (const f of list) f.addEventListener('load', syncHeight)
  // A full phone viewport can be taller than the editor's preview pane.
  // Once the document reaches its last viewport, pan the remaining pixels.
  function syncScroll() {
    const factor = scale()
    if (!factor) return
    for (const f of list) {
      const end = Math.max(0, (f.contentDocument?.documentElement?.scrollHeight || 0) - height(width))
      f.contentWindow?.scrollTo(0, Math.min(end, events.scrollTop / factor))
      const extra = Math.min(
        Math.max(0, height(width) * factor - holder.clientHeight),
        Math.max(0, events.scrollTop - end * factor),
      )
      f.style.translate = '0 ' + -extra + 'px'
    }
  }
  events.onscroll = syncScroll
  el._scroll = events
  if (slider) {
    holder.insertAdjacentHTML(
      'beforeend',
      `<span class="tag original">Original</span><span class="tag rebuilt">Rebuilt</span><span class="handle">${icon('ArrowLeftRight')}</span><input class="divider" type="range" min="0" max="100" value="58" aria-label="Compare original and rebuilt">`,
    )
    holder.querySelector('input').oninput = (e) => holder.style.setProperty('--cut', e.target.value + '%')
  }
}
export function compare(el, p, width) {
  frames(el, p, width, 'compare', true)
}
function fileMenu(d) {
  const m = modal(
    'Download as',
    `<button class="choice" id="htmlZip">${icon('FileCode', 24)}<span>HTML and CSS<small>Includes a small script for detected controls</small></span></button>
 <button class="choice" id="nextZip">${icon('Layers', 24)}<span>Next.js + Tailwind<small>App Router project with editable JSX</small></span></button><small>Images and fonts may load from the original site.</small>`,
  )
  for (const id of ['#htmlZip', '#nextZip'])
    $(id).onclick = () => {
      try {
        download(d, id === '#nextZip')
        m.close()
      } catch {
        toast('Check your HTML and try again.')
      }
    }
}
export function studio(d, avatar, save) {
  document.title = d.title + ' · WebToCode Studio'
  let index = 0,
    mode = 'rebuilt',
    play = false,
    width = 1440,
    field = 'html',
    timer,
    dirty = false
  const current = () => d.pages[index]
  document.body.classList.add('editing')
  $('#app').innerHTML = `<header class="studioHead">
 ${brand}<select aria-label="Choose page" id="pages">${d.pages.map((p, i) => `<option value="${i}">${esc(p.title)}</option>`).join('')}</select>
 <div class="tools"><a class="iconBtn" title="New build" aria-label="New build" href="/account">${icon('Plus', 18)}</a>${btn('Reload preview', 'RefreshCw', 'refresh')}${btn('Save changes', 'Save', 'save')}<a class="iconBtn" aria-label="All designs" title="All designs" href="/account/designs">${icon('Bookmark', 18)}</a>${btn('Share ZIP', 'Share2', 'share')}
 <button id="zip" class="primary">ZIP ${icon('ChevronDown', 15)}<i>${icon('Download', 16)}</i></button></div>${avatar}</header>
 <main class="studio"><section class="viewer"><div class="switch" id="sizes">${sizes.map((w, i) => `<button aria-label="${w}px" title="${w}px" aria-pressed="${w === width}">${icon(devices[i], 18)}</button>`).join('')}</div>
 <div class="tabs" id="modes">${['Rebuilt', 'Original', 'Difference', 'Split'].map((v, i) => `<button aria-pressed="${i === 0}" data-mode="${v.toLowerCase()}">${icon(['Sparkles', 'Globe', 'ScanLine', 'Layers'][i], 15)}${v}</button>`).join('')}</div>
 <div id="canvas"></div><div class="stats"><button class="play" aria-pressed="false" id="play">Play</button><span></span><a href="/view/${d.id}" id="report">Full report</a></div></section>
 <section class="editor"><div class="tabs" id="files">
 <button aria-pressed="true" data-type="html">${icon('CodeXml', 17)}index.html</button><button aria-pressed="false" data-type="code">${icon('Braces', 16)}style.css</button>
 <small id="status">Saved</small>${btn('Copy code', 'Copy', 'copy')}</div>
 <div class="code"><pre id="numbers" aria-hidden="true"></pre><textarea aria-label="Code editor" id="source" autocapitalize="off" autocomplete="off" spellcheck="false" wrap="off"></textarea></div></section></main>`
  function render() {
    const p = current()
    frames($('#canvas'), p, width, mode, false, 0, play)
    $('#play').setAttribute('aria-pressed', play)
    $('#play').textContent = play ? 'Stop' : 'Play'
    const s = p.scores.find((a) => a.width === width)
    $('.stats span').textContent = play
      ? 'Interactive preview · ' + width + 'px'
      : (p.changed ? 'Edited · ' : '') +
        (s
          ? pct(s.match) + ' layout at ' + width + 'px · ' + pct(average(s.scroll)) + ' on scroll'
          : width + 'px · Not measured')
  }
  const editor = $('#source')
  function numbers() {
    $('#numbers').textContent = Array.from({ length: editor.value.split('\n').length }, (_, i) => i + 1).join(
      '\n',
    )
    $('#numbers').scrollTop = editor.scrollTop
  }
  function file() {
    editor.value = current()[field]
    editor.scrollTop = editor.scrollLeft = 0
    numbers()
  }
  editor.onscroll = () => ($('#numbers').scrollTop = editor.scrollTop)
  editor.oninput = () => {
    current()[field] = editor.value
    dirty = true
    current().changed = true
    $('#status').textContent = 'Edited'
    numbers()
    clearTimeout(timer)
    timer = setTimeout(render, 350)
  }
  function select(b) {
    b.parentNode.querySelectorAll('[aria-pressed]').forEach((el) => el.setAttribute('aria-pressed', el === b))
  }
  $('#pages').onchange = (e) => {
    index = Number(e.target.value)
    file()
    render()
  }
  all('#sizes button').forEach(
    (b, i) =>
      (b.onclick = () => {
        select(b)
        width = sizes[i]
        render()
      }),
  )
  all('#modes button').forEach(
    (b) =>
      (b.onclick = () => {
        select(b)
        play = false
        mode = b.dataset.mode
        render()
      }),
  )
  all('#files button[data-type]').forEach(
    (b) =>
      (b.onclick = () => {
        select(b)
        field = b.dataset.type
        file()
      }),
  )
  $('#play').onclick = () => {
    play = !play
    mode = 'rebuilt'
    select($('#modes [data-mode="rebuilt"]'))
    render()
  }
  $('#refresh').onclick = render
  $('#save').onclick = async () => {
    try {
      await save()
      dirty = false
      $('#status').textContent = 'Saved'
      toast('Saved in this browser')
    } catch (e) {
      toast(e.message)
    }
  }
  $('#zip').onclick = () => fileMenu(d)
  $('#share').onclick = async () => {
    if (!navigator.share || !navigator.canShare) return fileMenu(d)
    const { archive } = await import('./export.js')
    const files = [new File([archive(d, false)], 'WebToCode.zip', { type: 'application/zip' })]
    if (!navigator.canShare({ files })) return fileMenu(d)
    try {
      await navigator.share({ files, title: d.title })
    } catch (e) {
      if (e.name !== 'AbortError') fileMenu(d)
    }
  }
  $('#copy').onclick = () => copy(editor.value)
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault()
      $('#save').click()
    }
    if (e.key === 'Tab' && e.target === editor) {
      e.preventDefault()
      editor.setRangeText('  ', editor.selectionStart, editor.selectionEnd, 'end')
      editor.dispatchEvent(new Event('input'))
    }
  })
  window.addEventListener('beforeunload', (e) => {
    if (dirty) {
      e.preventDefault()
      e.returnValue = true
    }
  })
  file()
  render()
  if (d.omitted.length || current().failed)
    toast('Some pages or stylesheets were unavailable. Check the full report.')
}
export function report(d) {
  document.title = 'Match report · WebToCode'
  document.body.classList.add('report')
  $('#app').innerHTML = `<main><a href="/studio/${d.id}">← Back to studio</a><h1>Match report</h1>
 <p>Layout scores compare element sizes, positions and styles at build time. New builds also compare both pages at four scroll positions. Use Compare pixels to check the latest saved preview, including edits.</p>
 ${d.omitted.length ? '<p>Skipped pages: ' + d.omitted.map(esc).join(', ') + '</p>' : ''}
 <select class="field" aria-label="Page">${d.pages.map((p, i) => `<option value="${i}">${esc(p.title)}</option>`).join('')}</select>
 <div id="measurements"></div></main>`
  let observer
  const update = () => {
    const p = d.pages[Number($('select').value)]
    $('#measurements').innerHTML =
      (p.failed ? '<p>Unavailable stylesheets: ' + p.failed + '</p>' : '') +
      (p.changed ? '<p>Your layout scores still describe the first build.</p>' : '') +
      (Number.isInteger(p.controls) && Number.isInteger(p.animations)
        ? '<p>' +
          p.controls +
          ' menu or tab controls · ' +
          p.animations +
          ' animations · Try Play in Studio.</p>'
        : '') +
      p.scores
        .map(
          (s) => `<section><h2>${s.width}px · ${pct(s.match)} layout match</h2>
  ${s.adjusted && Number.isFinite(s.before) ? '<p>Auto-correction improved layout from ' + pct(s.before) + ' to ' + pct(s.match) + '.</p>' : ''}
  <p>Scroll samples &nbsp; ${s.scroll.map(pct).join(' · ')}</p><div class="reportgrid">${['Original', 'Rebuilt', 'Difference'].map((m) => `<div><b>${m}</b><div data-mode="${m.toLowerCase()}" data-w="${s.width}"></div></div>`).join('')}</div><button class="pixelCheck" data-check="${s.width}">Compare pixels</button><div class="pixels" aria-live="polite"></div></section>`,
        )
        .join('')
    connectPixelChecks($('#measurements'), p, height)
    observer?.disconnect()
    const lazy = (observer = new IntersectionObserver(
      (entries) => {
        for (const { target: e, isIntersecting } of entries) {
          if (!e.isConnected) {
            lazy.unobserve(e)
            continue
          }
          if (isIntersecting && !e.childNodes.length) frames(e, p, Number(e.dataset.w), e.dataset.mode)
          if (!isIntersecting) {
            e._observer?.disconnect()
            e.replaceChildren()
          }
        }
      },
      { rootMargin: '120px' },
    ))
    all('[data-w]').forEach((e) => {
      const w = Number(e.dataset.w)
      e.style.aspectRatio = w + '/' + height(w)
      lazy.observe(e)
    })
  }
  $('select').onchange = update
  update()
}
