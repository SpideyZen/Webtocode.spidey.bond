import { session, signIn, signOut, readPage, sendFeedback, list, get, save, site } from './store.js'
import { $, all, esc, icon, brand, btn, toast, modal, copy, pct, average } from './ui.js'
import { doc, mount, parsePage, convert } from './engine.js'
import { download } from './export.js'
import { studio, compare, report } from './studio.js'

const root = $('#app'),
  path = location.pathname.split('/').filter(Boolean)
const query = new URLSearchParams(location.search)
const route = path[0] || 'account',
  tab = path[1] || 'build'
const navs = [
  ['build', 'Plus', 'Build'],
  ['designs', 'LayoutGrid', 'Designs'],
  ['plan', 'CreditCard', 'Plan'],
  ['invite', 'Gift', 'Invite'],
  ['profile', 'UserRound', 'Account'],
  ['feedback', 'MessageSquare', 'Feedback'],
]
const link = (n) => '/account' + (n === 'build' ? '' : '/' + n)
const plans = [
  ['starter', 'Starter', 'For a landing page or two', 99, '10 designs'],
  ['plus', 'Plus', 'For freelancers', 299, '30 designs'],
  ['pro', 'Premium', 'For a whole website', 999, 'Unlimited designs'],
]
let user,
  owner,
  designs = [],
  avatar,
  name
const hostname = (url) => new URL(url).hostname
const date = (n) =>
  new Date(n).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
const recent = () => designs.filter((d) => !d.trashed)
const months = new Date()
function count() {
  const ids = JSON.parse(localStorage.getItem('usage-' + owner) || '{}')
  return ids[months.toISOString().slice(0, 7)] || 0
}
function charge(n) {
  const usage = { [months.toISOString().slice(0, 7)]: count() + n }
  localStorage.setItem('usage-' + owner, JSON.stringify(usage))
}
function header() {
  const nav = navs
    .map(
      ([id, ico, label]) =>
        `<a href="${link(id)}" ${id === tab ? 'aria-current="page"' : ''}>${icon(ico, 21)}${label}</a>`,
    )
    .join('')
  return `<header class="appbar">${brand}<nav>${nav}</nav>${avatar}</header>`
}
function page(title, html, actions = '') {
  document.title = title + ' · WebToCode'
  root.innerHTML =
    header() +
    `<main class="workspace"><div class="flex pageTitle"><h1>${esc(title)}</h1>${actions}</div>${html}</main>`
}
function goLogin() {
  if (route === 'account' && tab !== 'build') sessionStorage.setItem('after-login', link(tab))
  const failure =
    query.get('error_description') ||
    query.get('error') ||
    (query.has('code') ? 'The sign-in link expired. Try again.' : '')
  root.innerHTML = `<main class="center"><section class="login panel">${brand}
 <h1>Welcome to WebToCode</h1><p>Sign in or create your account in one step.</p>
 ${[
   ['Link2', 'Paste any link', 'A public page you have permission to use.'],
   ['CodeXml', 'Get code you can edit', 'HTML and CSS, or Next.js with Tailwind.'],
   ['Gift', '5 free designs every month', 'No card needed.'],
 ]
   .map(
     ([ic, t, b]) =>
       `<div class="benefit"><i>${icon(ic, 21)}</i><div><strong>${t}</strong><small>${b}</small></div></div>`,
   )
   .join('')}
 <p id="error" role="alert" ${failure ? '' : 'hidden'}>${esc(failure)}</p>
 <button class="google" id="login"><svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3q0-1.15-.22-2.3H12v4.5h6.45q-.48 2.24-2.4 3.61v3h3.88c2.23-2.05 3.57-5.08 3.57-8.81"/><path fill="#34A853" d="M12 24c3.24 0 5.98-1.08 7.93-2.9l-3.88-3A7.3 7.3 0 0 1 5.16 14.3H1.14v3.1A12 12 0 0 0 12 24"/><path fill="#FBBC05" d="M5.16 14.3a7 7 0 0 1 0-4.6V6.6H1.14a12 12 0 0 0 0 10.8Z"/><path fill="#EA4335" d="M12 4.75c1.86 0 3.52.64 4.83 1.9l3.53-3.5A12 12 0 0 0 1.14 6.6l4.02 3.1A7.2 7.2 0 0 1 12 4.75"/></svg>Continue with Google</button>
 <a class="try" href="/account?demo=1">Try the studio as a guest ${icon('ArrowRight', 16)}</a>
 <footer><a href="/terms">Terms of use</a><a href="/privacy">Privacy policy</a></footer></section></main>`
  $('#login').onclick = async () => {
    $('#login').disabled = true
    try {
      await signIn()
    } catch (e) {
      $('#error').hidden = false
      $('#error').textContent = e.message
      $('#login').disabled = false
    }
  }
}
function info() {
  const privacy = route === 'privacy'
  const title = privacy ? 'Privacy policy' : 'Terms of use'
  root.innerHTML = `<main class="center"><article class="panel login">${brand}<h1>${title}</h1>
 ${privacy ? '<p>Google and Supabase handle sign-in. Profile details and sessions are used to identify your workspace. Feedback is sent to Supabase.</p><p>Pages you request are fetched through Cloudflare. Previews and exports may load images or fonts from their source. Use only public links without personal information or tokens.</p><p>Designs and edits stay in this browser, including after sign-out. Save to cloud uploads the chosen design, its preview and code to your private Supabase backups. Remove cloud copies through Designs. Clear browser site data to remove local copies.</p>' : '<p>Only rebuild public pages you own or have permission to reproduce. Respect copyright and privacy. Do not use a design to impersonate a service or collect credentials.</p><p>Exports reconstruct public layouts and supported controls. Source scripts, forms and authenticated content are excluded. Check rights to assets and inspect exported code before use.</p><p>Paid plans and checkout are demonstrations. No purchase is made.</p>'}
 <a class="primary" href="/sign-in">Back to sign in</a></article></main>`
}
function quota() {
  const remaining = 5 - Math.min(count(), 5)
  const next = new Date(months.getFullYear(), months.getMonth() + 1, 1).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  return user
    ? `<a class="quota" href="/account/plan"><b style="--left:${remaining * 20}%"><span>${remaining}</span></b><div>Designs left<small>${remaining} of 5, renews ${next}</small></div></a>`
    : '<a class="smallbtn" href="/sign-in">Sign in with Google</a>'
}
function preview(el, p) {
  const iframe = document.createElement('iframe')
  iframe.tabIndex = -1
  iframe.title = 'Design preview'
  el.append(iframe)
  mount(iframe, doc(p, true))
  new ResizeObserver(([e], o) => {
    if (!el.isConnected) o.disconnect()
    else iframe.style.transform = 'scale(' + e.contentRect.width / 1440 + ')'
  }).observe(el)
}
function build() {
  page(
    'New build',
    `<div id="builder">
 <div id="error" role="alert" hidden></div>
 <form class="buildbox" id="buildForm">
 <textarea id="address" name="address" rows="2" maxlength="2048" inputmode="url" autocorrect="off" autocomplete="url" autocapitalize="off" spellcheck="false" placeholder="Paste a website address" aria-label="Website address" required></textarea>
 <div class="switch" id="mode"><button type="button" aria-pressed="true">Only this link</button><button type="button" aria-pressed="false">Whole website <em>Beta</em></button></div>
 <div class="pair"><button type="button" id="custom">${icon('SlidersHorizontal', 16)} Customize</button><button type="button" aria-pressed="false" id="fast">${icon('Zap', 16)}Fast mode <i class="toggle"></i></button></div>
 <button class="primary" id="run">Build page</button>
 </form>
 <div class="under"><button id="sample">${icon('Sparkles', 15)} Try a sample</button><label>${icon('Upload', 15)} Open file<input type="file" id="upload" accept=".htm,.html,.mhtml,.mht,text/html,multipart/related,message/rfc822" hidden></label></div>
 ${user ? '' : '<p class="muted">Guest mode · Try a sample or open an HTML or Chrome MHTML file. <a href="/sign-in">Sign in</a> to build from a URL.</p>'}</div>
 <section class="recent"><div class="flex"><h2>Recent designs</h2><a href="/account/designs">See all ${icon('ArrowRight', 14)}</a></div>
 <div class="cards">${recent()
   .slice(0, 6)
   .map(
     (d) =>
       `<a href="/studio/${d.id}"><div class="thumb"></div><strong>${esc(d.title)}</strong><small>${esc(hostname(d.url))}</small></a>`,
   )
   .join('')}</div>
 ${recent().length ? '' : '<div class="empty">' + icon('LayoutGrid', 26) + '<span>Your builds will appear here</span></div>'}
 <p class="muted">Saved in this browser. ${user ? 'Use Designs → ••• to save a cloud copy. Open file accepts HTML and MHTML.' : 'Download a ZIP to keep a copy.'}</p></section>`,
    quota(),
  )
  all('.thumb').forEach((el, i) => preview(el, recent()[i].pages[0]))
  const address = $('#address'),
    run = $('#run')
  address.value = sessionStorage.getItem('wtc-address') || ''
  let whole = false,
    fast = false,
    title = '',
    images = true,
    render = false
  all('#mode button').forEach(
    (b, i) =>
      (b.onclick = () => {
        whole = !!i
        all('#mode button').forEach((el) => el.setAttribute('aria-pressed', el === b))
        run.textContent = whole ? 'Find pages' : 'Build page'
      }),
  )
  $('#fast').onclick = (e) => {
    fast = !fast
    e.currentTarget.setAttribute('aria-pressed', fast)
    toast(fast ? 'Desktop only · 1440px' : 'All four screen sizes')
  }
  $('#custom').onclick = async () => {
    const m = modal(
      'Customize',
      `<label>Design name<input class="field" id="customName" maxlength="120" placeholder="Use the page title" value="${esc(title)}"></label><label class="tick"><input type="checkbox" id="images" ${images ? 'checked' : ''}>Include images</label><div id="browserMode"></div><p>Fast mode checks only desktop. Standard mode also measures wide, tablet and phone layouts.</p><button class="primary" id="done">Done</button>`,
    )
    if (user) {
      const slot = m.querySelector('#browserMode')
      fetch('/api/page', { signal: AbortSignal.timeout(5000) })
        .then((r) => r.json())
        .then((data) => {
          if (!slot.isConnected) return
          if (data.browser) {
            slot.innerHTML =
              '<label class="tick"><input type="checkbox" id="render">Render JavaScript before capture</label><small>One public page per build. Uses the site’s Cloudflare browser allowance.</small>'
            slot.querySelector('input').checked = render
          } else
            slot.innerHTML =
              '<small>For JavaScript pages, use Open file with a Chrome MHTML snapshot.</small>'
        })
        .catch(() => {})
    }
    $('#done').onclick = () => {
      title = $('#customName').value.trim()
      images = $('#images').checked
      render = $('#render')?.checked ?? render
      m.close()
    }
  }
  address.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      $('#buildForm').requestSubmit()
    }
  }
  $('#buildForm').onsubmit = (e) => {
    e.preventDefault()
    const value = address.value.trim()
    try {
      if (!value) throw Error()
      const url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value)
      if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.'))
        throw Error()
      url.hash = ''
      sessionStorage.setItem('wtc-address', url.href)
      if (!user) {
        sessionStorage.removeItem('wtc-guest')
        location.assign('/sign-in')
        return
      }
      if (count() >= 5) {
        showError('All five local builds used this month. You can still open HTML files or try a sample.')
        return
      }
      if (whole && render) {
        showError('Choose Only this link for JavaScript rendering or turn it off in Customize.')
        return
      }
      start({ url: url.href, fast, whole, title, images, render })
    } catch {
      showError('Enter a public HTTPS address, such as https://example.org/')
    }
  }
  $('#sample').onclick = () => start({ url: site + '/', sample: true, fast, images, title })
  $('#upload').onchange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    e.target.value = ''
    try {
      const { openFile } = await import('./snapshot.js')
      const payload = await openFile(file)
      start({ url: payload.url, payload, fast, images, title: title || file.name })
    } catch (err) {
      showError(err.message || 'Could not open this file.')
    }
  }
}
function showError(message) {
  $('#error').hidden = false
  $('#error').textContent = message
}
function choosePages(url, links, max, signal, inspect) {
  return new Promise((resolve) => {
    const m = modal(
      'Choose pages',
      `<p>Select up to ${max} pages on this site, including the first. Select a linked page to find links inside it.</p>
    <div class="choices"></div>
    <p role="status" class="muted" id="discovery"></p>
    <button id="deeper" class="choice">Find more links</button>
    <button class="primary" id="multi">Build selected pages</button>`,
    )
    let selected = null,
      busy = false
    const choices = $('.choices'),
      deeper = $('#deeper'),
      submit = $('#multi'),
      status = $('#discovery')
    const known = new Set(),
      inspected = new Set([url])
    const checked = () => [...choices.querySelectorAll('input:checked')].map((input) => input.value)
    function add(list) {
      for (const link of list) {
        if (known.has(link) || known.size >= 150 || new URL(link).origin !== new URL(url).origin) continue
        const item = document.createElement('label')
        const box = document.createElement('input')
        box.type = 'checkbox'
        box.value = link
        box.checked = box.disabled = link === url
        item.append(box, ' ' + new URL(link).pathname)
        choices.append(item)
        known.add(link)
      }
    }
    function refresh() {
      const list = checked()
      submit.disabled = busy || list.length > max
      submit.textContent =
        list.length > max ? 'Select up to ' + max + ' pages' : 'Build selected pages (' + list.length + ')'
      deeper.hidden = inspected.size >= max || known.size >= 150 || !list.some((u) => !inspected.has(u))
      deeper.disabled = busy || list.length > max
    }
    add([url, ...links])
    refresh()
    choices.onchange = refresh
    m.onclose = () => {
      m.onclose = null
      resolve(selected)
    }
    signal.addEventListener('abort', () => m.close(), { once: true })
    deeper.onclick = async () => {
      if (busy) return
      busy = true
      refresh()
      const prior = known.size
      let skipped = 0
      for (const u of checked()) {
        if (!m.open || signal.aborted) return
        if (inspected.has(u) || inspected.size >= max) continue
        inspected.add(u)
        status.textContent = 'Reading ' + new URL(u).pathname + '…'
        try {
          const page = await inspect(u)
          if (!m.open || signal.aborted) return
          add(page.links)
        } catch {
          skipped++
        }
      }
      busy = false
      refresh()
      status.textContent =
        known.size - prior + ' new links' + (skipped ? ' · ' + skipped + ' unavailable' : '')
      if (known.size > prior) choices.children[prior]?.scrollIntoView({ block: 'nearest' })
    }
    submit.onclick = () => {
      const urls = checked()
      if (busy || urls.length > max) return
      selected = urls
      m.close()
    }
  })
}
async function start(opt) {
  const startTime = Date.now(),
    steps = [
      'Open the page',
      'Read the desktop design',
      'Identify content and controls',
      'Read the other screen sizes',
      'Generate HTML, CSS and motion',
      'Compare and correct the design',
    ]
  const controller = new AbortController(),
    signal = controller.signal
  $('#builder').innerHTML =
    `<div class="buildbox loading"><div class="flex"><strong>${esc(hostname(opt.url))}</strong><button id="cancel">${icon('X', 16)} Cancel</button></div><div class="wait"><span class="spin"></span></div><div class="flex"><b id="step"></b><span id="elapsed"></span></div>${steps.map((s, i) => `<div class="step">${icon('Check', 16)}${s}</div>`).join('')}</div>`
  $('#cancel').onclick = () => {
    controller.abort()
    build()
  }
  const timer = setInterval(() => {
    if ($('#elapsed')) $('#elapsed').textContent = Math.floor((Date.now() - startTime) / 1000) + 's'
  }, 1000)
  let index = 0,
    urls = [opt.url]
  function step(i, width) {
    signal.throwIfAborted()
    $('#step').textContent =
      (urls.length > 1 ? 'Page ' + (index + 1) + '/' + urls.length + ' · ' : '') +
      'Step ' +
      (i + 1) +
      ' of 6' +
      (width ? ' · ' + width + 'px' : '')
    all('.step').forEach(
      (el, j) => (el.className = 'step ' + (j < i ? 'finished' : i === j ? 'current' : '')),
    )
  }
  async function fetchPage(url) {
    step(0)
    let payload
    if (opt.sample) {
      const cssUrl = site + '/css/style.css'
      const [html, css, home] = await Promise.all(
        ['/', '/css/style.css', '/css/home.css'].map(async (path) => (await fetch(path, { signal })).text()),
      )
      payload = {
        url: site + '/',
        html,
        styles: {
          [cssUrl]: { url: cssUrl, text: css },
          [site + '/css/home.css']: { url: site + '/css/home.css', text: home },
        },
      }
    } else if (opt.payload) payload = opt.payload
    else payload = await readPage(url, signal, opt.render)
    const page = parsePage(payload)
    if (!opt.images) {
      page.markup = page.markup.replace(/\ssrc="[^"]*"/gi, '')
      page.css += '\n*{background-image:none!important}'
    }
    return page
  }
  try {
    const first = await fetchPage(opt.url)
    const cache = new Map([[first.url, first]])
    const seen = new Set()
    async function inspect(url) {
      if (!cache.has(url)) {
        const page = await fetchPage(url)
        if (new URL(page.url).origin !== new URL(first.url).origin) throw Error('Off-site redirect.')
        cache.set(url, page)
      }
      return cache.get(url)
    }
    if (opt.whole) {
      urls = await choosePages(first.url, first.links, Math.max(1, 5 - count()), signal, inspect)
      if (!urls) {
        controller.abort()
        build()
        return
      }
    }
    const pages = [],
      omitted = []
    for (const url of urls) {
      try {
        const page = index ? await inspect(url) : first
        if (seen.has(page.url)) throw Error('This page was already added.')
        const result = await convert(page, { ...opt, pageNumber: pages.length + 1 }, step, signal)
        result.requestedUrl = url
        pages.push(result)
        seen.add(page.url)
        cache.delete(url)
      } catch (err) {
        if (!index || signal.aborted) throw err
        omitted.push(url)
      }
      index++
    }
    signal.throwIfAborted()
    const d = {
      id: crypto.randomUUID(),
      title: opt.title || first.title,
      url: first.url,
      kind: opt.whole ? 'website' : 'page',
      created: Date.now(),
      ms: Date.now() - startTime,
      pages,
      omitted,
    }
    await save(owner, d)
    if (!opt.sample && !opt.payload) charge(pages.length)
    sessionStorage.removeItem('wtc-address')
    location.assign('/studio/' + d.id)
  } catch (e) {
    if (!signal.aborted) {
      build()
      showError(e.message)
    }
  } finally {
    clearInterval(timer)
  }
}

function library() {
  page(
    'Designs',
    `<div class="switch" id="filters">${['All', 'Pages', 'Websites', 'Trash'].map((t, i) => `<button aria-pressed="${i === 0}">${t}</button>`).join('')}</div>
 <div class="search"><label>${icon('Search', 18)}<input type="search" placeholder="Search by name or address" aria-label="Search designs"></label>
 <select aria-label="Sort designs" id="sort"><option>Newest first</option><option>Oldest first</option><option>Name</option></select></div>
 <div id="designs" class="panel"></div>`,
    user ? '<button class="smallbtn" id="backups">' + icon('Layers', 16) + ' Cloud backups</button>' : '',
  )
  if (user)
    $('#backups').onclick = async () => {
      const { cloudLibrary } = await import('./backups.js')
      cloudLibrary(owner, designs)
    }
  let filter = 0,
    opened = ''
  function redraw() {
    const query = $('.search input').value.trim().toLowerCase(),
      sort = $('#sort').selectedIndex
    const visible = designs
      .filter(
        (d) =>
          (filter === 3
            ? d.trashed
            : !d.trashed && (!filter || d.kind === (filter === 1 ? 'page' : 'website'))) &&
          (d.title + ' ' + d.url).toLowerCase().includes(query),
      )
      .sort((a, b) =>
        sort === 2
          ? a.title.localeCompare(b.title)
          : sort === 1
            ? a.created - b.created
            : b.created - a.created,
      )
    $('#designs').innerHTML =
      `<div class="tableline head"><span>Name</span><span>Pages</span></div>` +
      visible
        .map(
          (d) =>
            `<article><div class="tableline"><button data-open="${d.id}"><span><b>${esc(d.title)}</b><small>${esc(hostname(d.url))}</small></span>${icon(d.id === opened ? 'ChevronUp' : 'ChevronDown', 15)}</button><span>${d.pages.length} page${d.pages.length > 1 ? 's' : ''}</span><button class="iconBtn" data-more="${d.id}" aria-label="Design options">${icon('Ellipsis')}</button></div>${d.id === opened ? '<div class="detail"></div>' : ''}</article>`,
        )
        .join('') +
      (visible.length
        ? ''
        : '<div class="empty">' +
          icon('FolderOpen', 28) +
          'No designs here<a href="/account">New build</a></div>')
    all('[data-open]').forEach(
      (b) =>
        (b.onclick = () => {
          opened = b.dataset.open === opened ? '' : b.dataset.open
          redraw()
        }),
    )
    all('[data-more]').forEach(
      (b) =>
        (b.onclick = () => {
          const d = visible.find((e) => e.id === b.dataset.more)
          const m = modal(
            'Design options',
            `<input class="field" id="newname" maxlength="120" value="${esc(d.title)}"><button class="primary" id="rename">Save name</button><button class="wide" id="download">${icon('Download')}Download ZIP</button>${user ? '<button class="wide" id="backup">' + icon('Upload') + ' Save to cloud</button>' : ''}<button class="wide" id="trash">${icon(d.trashed ? 'RotateCcw' : 'Trash2')}${d.trashed ? 'Restore design' : 'Move to trash'}</button>`,
          )
          $('#download').onclick = () => download(d)
          if (user)
            $('#backup').onclick = async () => {
              m.close()
              const { backup } = await import('./backups.js')
              backup(owner, d)
            }
          $('#rename').onclick = async () => {
            d.title = $('#newname').value.trim() || d.title
            await save(owner, d)
            m.close()
            redraw()
          }
          $('#trash').onclick = async () => {
            d.trashed = !d.trashed
            await save(owner, d)
            m.close()
            redraw()
          }
        }),
    )
    const d = visible.find((e) => e.id === opened)
    if (d) {
      const p = d.pages[0]
      $('.detail').innerHTML =
        `<div id="slider"></div><div class="scores">${p.scores.map((s) => `<span>${{ 1920: 'Wide', 1440: 'Desktop', 768: 'Tablet', 390: 'Phone' }[s.width]}<b>${pct(s.match)}</b></span>`).join('')}</div>
    <small>Layout match at build time · first page</small><hr>
    <dl><dt>Address</dt><dd><a target="_blank" rel="noreferrer" href="${esc(d.url)}">${esc(d.url.split('://')[1])}</a></dd><dt>Built</dt><dd>${date(d.created)}</dd><dt>Time needed</dt><dd>${Math.floor(d.ms / 60000)} min ${Math.floor(d.ms / 1000) % 60} s</dd><dt>Match while scrolling</dt><dd>${pct(average(p.scores.flatMap((s) => s.scroll)))}</dd></dl>
    <a href="/studio/${d.id}" class="primary fit">Edit in studio</a>`
      compare($('#slider'), p, 1440)
    }
  }
  all('#filters button').forEach(
    (b, i) =>
      (b.onclick = () => {
        filter = i
        all('#filters button').forEach((el) => el.setAttribute('aria-pressed', el === b))
        redraw()
      }),
  )
  $('.search input').oninput = redraw
  $('#sort').onchange = redraw
  redraw()
}
function pricing() {
  page(
    'Plans',
    `<p class="muted">Free plan active · Paid plans are demos. No payment is collected.</p><div class="prices">${plans.map(([id, t, sub, price, n]) => `<article class="panel ${id === 'plus' ? 'best' : ''}"><div class="flex"><h2>${t}</h2>${id === 'plus' ? '<em>Recommended</em>' : ''}</div><small>${sub}</small><p><b>৳${price}</b> / 30 days</p>${[n, 'Skip the line', 'Download all designs', id === 'pro' ? 'Up to 50 pages per website' : 'HTML and CSS, or Next.js + Tailwind'].map((t) => '<div>' + icon('Check', 16) + t + '</div>').join('')}<a class="${id === 'plus' ? 'primary' : 'wide'}" href="/checkout?plan=${id}">Pay ৳${price} with bKash · Demo</a></article>`).join('')}</div>`,
  )
}
function checkout(id) {
  const p = plans.find((plan) => plan[0] === id) || plans[0]
  root.innerHTML = `<main class="center"><article class="panel login">${brand}<h1>${p[1]} plan</h1><p>৳${p[3]} / 30 days</p><div class="bkash">bKash <em>DEMO</em></div><p>This is a checkout preview. No money will be taken and your plan will stay free.</p><button class="wide" id="simulate">Simulate payment</button><a class="try" href="/account/plan">Back to plans</a></article></main>`
  $('#simulate').onclick = () => {
    $('#simulate').disabled = true
    $('#simulate').textContent = 'Demo complete · No charge'
  }
}
function profile() {
  page(
    'Account',
    `<div class="identity">${avatar}<div><h2>${esc(name)}</h2><small>${esc(user?.email || 'Local preview')}</small></div></div>
 <div class="setting"><div>Free plan<small>${Math.max(0, 5 - count())} of 5 designs left this month</small></div><a class="smallbtn" href="/account/plan">See plans</a></div>
 <div class="setting"><div>Storage<small>Designs are local. ${user ? 'Use the ••• menu in Designs to back up a project to your account.' : 'Download a ZIP to keep a copy.'}</small></div><a class="smallbtn" href="/account/designs">Designs</a></div>
 <div class="setting"><div>${user ? 'Google account' : 'Guest workspace'}<small>${user ? 'Signed in with Google' : 'Sign in to build from a public address.'}</small></div>${user ? '<button id="logout">' + icon('LogOut', 16) + ' Sign out</button>' : '<a class="smallbtn" href="/sign-in">Sign in</a>'}</div>
 <footer><a href="/privacy">Privacy policy</a><a href="/terms">Terms of use</a></footer>`,
  )
  if (user) $('#logout').onclick = () => signOut().catch((e) => toast(e.message))
}
function invite() {
  page(
    'Invite',
    `<div class="panel padded">${icon('Gift', 34)}<h2>Invite a friend</h2><p>Share WebToCode with someone who builds for the web.</p><input class="field" aria-label="Website link" readonly value="${site}/"><button class="primary" id="invite">${icon('Copy', 17)} Copy invite link</button></div>`,
  )
  $('#invite').onclick = () => copy(site + '/')
}
function feedback() {
  page(
    'Feedback',
    `<form class="panel padded"><h2>How can we improve?</h2><select class="field" aria-label="Feedback type"><option value="idea">Idea</option><option value="problem">Problem</option><option value="praise">Praise</option></select><textarea class="field" rows="6" placeholder="Write your feedback…" maxlength="3000" required></textarea>${user ? '<button class="primary">Send feedback</button>' : '<a class="primary" href="/sign-in">Sign in to send</a>'}</form>`,
  )
  $('form').onsubmit = async (e) => {
    e.preventDefault()
    const text = $('textarea').value.trim()
    if (!text) return
    const b = $('form button')
    b.disabled = true
    try {
      await sendFeedback($('select').value, text)
      $('form').reset()
      toast('Thank you. Feedback sent.')
    } catch (e) {
      toast(e.message)
    } finally {
      b.disabled = false
    }
  }
}
async function init() {
  if (['privacy', 'terms'].includes(route)) return info()
  if (route === 'checkout' || query.has('plan')) return checkout(query.get('plan'))
  const s = await session()
  user = s?.user
  if (route === 'sign-in') {
    if (!user) return goLogin()
    const back = sessionStorage.getItem('after-login')
    sessionStorage.removeItem('after-login')
    location.replace(/^\/account\/[a-z]+$/.test(back) ? back : '/account')
    return
  }
  if (query.has('demo')) sessionStorage.setItem('wtc-guest', 'true')
  if (!user && !sessionStorage.getItem('wtc-guest') && !(route === 'account' && tab === 'plan'))
    return goLogin()
  owner = user?.id || 'guest'
  name = user?.user_metadata?.full_name || user?.email || 'Guest'
  avatar = `<a class="avatar" href="/account/profile" title="Account">${esc(name[0].toUpperCase())}</a>`
  if (route === 'studio' || route === 'view') {
    const d = await get(owner, tab)
    if (!d) {
      page(
        'Design unavailable',
        '<p>This design is not on this device. You can restore a saved cloud copy from Designs.</p><a href="/account/designs">Open Designs</a>',
      )
      return
    }
    return route === 'view' ? report(d) : studio(d, avatar, () => save(owner, d))
  }
  designs = (await list(owner)).sort((a, b) => b.created - a.created)
  const screens = { build, designs: library, profile, plan: pricing, feedback, invite }
  ;(Object.hasOwn(screens, tab) ? screens[tab] : build)()
}
init().catch((err) => {
  root.innerHTML = `<main class="center"><div class="panel login">${brand}<p>${esc(err.message)}</p><a class="primary" href="/">Go home</a></div></main>`
})
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload()
})
