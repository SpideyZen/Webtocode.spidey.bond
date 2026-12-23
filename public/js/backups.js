import { origin, key } from './config.js'
import { session, save } from './store.js'
import { parsePage, sizes } from './engine.js'
import { esc, icon, modal, toast } from './ui.js'

const idPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const summary = 'design_id,revision,updated_at,slot,title'
const stale = 'The cloud copy has changed. Restore the latest version or keep your local copy.'

async function request(owner, query, method = 'GET', body) {
  const auth = await session()
  if (!auth || auth.user.id !== owner) throw Error('Sign in again to open your cloud backups.')
  const res = await fetch(origin + '/rest/v1/wtc_snapshots?select=' + query, {
    method,
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + auth.access_token,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  if (res.status === 404)
    throw Error('Cloud backups are not enabled on this project yet. Your local copy stays available.')
  if (res.status === 409) throw Error(stale)
  if (!res.ok) throw Error('Cloud unavailable. Try again later. Your local copy is safe.')
  return res.json()
}
const list = (owner) => request(owner, summary + '&order=updated_at.desc&limit=16')
const where = (row) =>
  '&design_id=eq.' + encodeURIComponent(row.design_id) + '&revision=eq.' + encodeURIComponent(row.revision)

async function transform(input, compress, limit) {
  const stream = compress ? new CompressionStream('gzip') : new DecompressionStream('gzip')
  const reader = new Blob([input]).stream().pipeThrough(stream).getReader()
  let length = 0
  const parts = []
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.length
    if (length > limit) {
      await reader.cancel()
      throw Error('This design exceeds the cloud size limit. Use a ZIP instead.')
    }
    parts.push(value)
  }
  return new Blob(parts)
}
async function encode(design) {
  const { owner, revision, ...data } = design
  const json = new TextEncoder().encode(JSON.stringify({ version: 1, design: data }))
  if (json.length > 12 * 1024 ** 2) throw Error('Design too large for a cloud backup. Use a ZIP instead.')
  const gzip = await transform(json, true, 1024 ** 2)
  const bytes = new Uint8Array(await gzip.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(binary)
}
function check(ok) {
  if (!ok) throw Error('This backup is invalid or from an unsupported version.')
}
function urlOK(raw) {
  const u = new URL(raw)
  return u.protocol === 'https:' && !u.username && !u.password && u.href === raw
}
async function decode(row) {
  const bytes = Uint8Array.from(atob(row.payload), (c) => c.charCodeAt(0))
  const blob = await transform(bytes, false, 12 * 1024 ** 2)
  const { version, design: d } = JSON.parse(await blob.text())
  check(version === 1 && idPattern.test(d.id) && row.design_id === d.id && idPattern.test(row.revision))
  check(typeof d.title === 'string' && urlOK(d.url) && Number.isFinite(d.created) && Number.isFinite(d.ms))
  check(Array.isArray(d.pages) && d.pages.length > 0 && d.pages.length <= 5 && Array.isArray(d.omitted))
  for (const p of d.pages) {
    check(
      urlOK(p.url) && [p.html, p.code, p.markup, p.body, p.css, p.title].every((v) => typeof v === 'string'),
    )
    check(
      Array.isArray(p.scores) &&
        p.scores.length <= 4 &&
        p.scores.every((s) => sizes.includes(s.width) && Array.isArray(s.scroll) && s.scroll.length <= 4),
    )
    check(!p.failed || Number.isInteger(p.failed))
    // Treat stored client content as untrusted, including the original preview.
    const original = parsePage({
      url: p.url,
      html:
        '<html' + (typeof p.root === 'string' ? p.root : '') + '><body' + p.body + '>' + p.markup + '</body>',
    })
    p.markup = original.markup
    p.root = original.root
    p.body = original.body
    p.css = p.css.replace(/<\/style/gi, '<\\/style')
  }
  d.revision = row.revision
  return d
}

export async function backup(owner, d) {
  const m = modal(
    'Save a cloud copy',
    `<p>Save “${esc(d.title)}” with its source preview and editable code to your private Supabase account. Up to 16 backups, 1 MB compressed each. Repeat after editing to update the copy.</p><p role="alert"></p><button class="primary">Save to cloud</button>`,
  )
  const button = m.querySelector('.primary')
  button.onclick = async () => {
    button.disabled = true
    try {
      const payload = await encode(d)
      const rows = await list(owner)
      const prev = rows.find((r) => r.design_id === d.id)
      if (prev && prev.revision !== d.revision) throw Error(stale)
      const body = { title: d.title.slice(0, 240), payload }
      if (!prev) {
        body.design_id = d.id
        body.slot = Array.from({ length: 16 }, (_, i) => i + 1).find((n) => !rows.some((r) => r.slot === n))
        if (!body.slot) throw Error('Cloud storage is full. Remove an older cloud copy first.')
      }
      const [saved] = await request(owner, summary + (prev ? where(prev) : ''), prev ? 'PATCH' : 'POST', body)
      if (!saved) throw Error(stale)
      d.revision = saved.revision
      await save(owner, d)
      if (button.isConnected) m.close()
      toast('Cloud backup saved.')
    } catch (e) {
      if (button.isConnected) {
        m.querySelector('[role=alert]').textContent = e.message
        button.disabled = false
      }
    }
  }
}

export async function cloudLibrary(owner, local) {
  const m = modal('Cloud backups', '<p id="cloudList">Loading your backups…</p>')
  const target = m.querySelector('#cloudList')
  try {
    const rows = await list(owner)
    if (!target.isConnected) return
    target.textContent =
      rows.length +
      ' of 16 backups used. ' +
      (rows.length
        ? 'Restoring never overwrites your work on this device.'
        : 'Open a design’s ••• menu and select Save to cloud.')
    for (const row of rows) {
      check(idPattern.test(row.design_id) && idPattern.test(row.revision))
      const el = document.createElement('div')
      el.className = 'cloudItem'
      const duplicate = local.some((d) => d.id === row.design_id)
      el.innerHTML = `<b>${esc(row.title)}</b><small>${esc(new Date(row.updated_at).toLocaleString())}</small><div class="flex"><button class="smallbtn">${icon('Download', 16)} ${duplicate ? 'Restore as copy' : 'Restore'}</button><button class="iconBtn" aria-label="Remove cloud copy">${icon('Trash2', 17)}</button></div>`
      m.append(el)
      const [restore, remove] = el.querySelectorAll('button')
      async function operate(fn) {
        restore.disabled = remove.disabled = true
        try {
          await fn()
        } catch (e) {
          target.textContent = e.message
          target.scrollIntoView({ block: 'nearest' })
        } finally {
          restore.disabled = remove.disabled = false
        }
      }
      restore.onclick = () =>
        operate(async () => {
          const [data] = await request(owner, summary + ',payload' + where(row))
          if (!data) throw Error(stale)
          const d = await decode(data)
          if (duplicate) {
            d.id = crypto.randomUUID()
            delete d.revision
            d.title = d.title.slice(0, 215) + ' (restored)'
          }
          d.trashed = false
          await save(owner, d)
          if (el.isConnected) location.assign('/studio/' + d.id)
        })
      remove.onclick = () => {
        if (!confirm('Remove this cloud backup? Local designs will stay on this device.')) return
        operate(async () => {
          const deleted = await request(owner, 'design_id' + where(row), 'DELETE')
          if (!deleted.length) throw Error(stale)
          if (el.isConnected) {
            m.close()
            cloudLibrary(owner, local)
          }
        })
      }
    }
  } catch (e) {
    target.textContent = e.message
  }
}
