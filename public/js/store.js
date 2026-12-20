import { AuthClient } from './vendor.js'
import { origin, key } from './config.js'
const auth = new AuthClient({
  url: origin + '/auth/v1',
  headers: { apikey: key },
  storageKey: 'wtc-auth',
  flowType: 'pkce',
  autoRefreshToken: true,
  persistSession: true,
  detectSessionInUrl: true,
})
export const site = 'https://webtocode.spidey.bond'
export async function session() {
  const { data, error } = await auth.getSession()
  if (error) throw error
  return data.session
}
export async function signIn() {
  if (location.origin !== site) {
    location.assign(site + '/sign-in')
    return
  }
  const { error } = await auth.signInWithOAuth({ provider: 'google', options: { redirectTo: site + '/' } })
  if (error) throw error
}
export async function signOut() {
  const { error } = await auth.signOut({ scope: 'local' })
  if (error) throw error
  sessionStorage.clear()
  location.replace('/')
}
export async function sendFeedback(kind, message) {
  const s = await session()
  if (!s) throw Error('Sign in to send feedback.')
  const r = await fetch(origin + '/rest/v1/wtc_feedback', {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + s.access_token,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ kind, message, page_url: location.origin + location.pathname }),
  })
  if (!r.ok) throw Error('Feedback was not saved. Please try again.')
}
export async function readPage(url, signal, render = false) {
  const s = await session()
  if (!s) throw Error('Sign in to build a website.')
  const r = await fetch('/api/page', {
    method: 'POST',
    signal,
    headers: { Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, render }),
  })
  if (!r.headers.get('Content-Type')?.includes('application/json'))
    throw Error('The page reader is unavailable. Try again later.')
  const result = await r.json()
  if (!r.ok) throw Error(result.error)
  return result
}

let connection
async function query(owner, op, value) {
  if (!connection)
    connection = new Promise((resolve, reject) => {
      const req = indexedDB.open('webtocode', 1)
      req.onupgradeneeded = () => {
        const s = req.result.createObjectStore('designs', { keyPath: ['owner', 'id'] })
        s.createIndex('owner', 'owner')
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  const db = await connection
  return new Promise((resolve, reject) => {
    const tx = db.transaction('designs', op === 'put' ? 'readwrite' : 'readonly')
    const s = tx.objectStore('designs')
    const req =
      op === 'all'
        ? s.index('owner').getAll(owner)
        : op === 'put'
          ? s.put({ ...value, owner })
          : s.get([owner, value])
    tx.oncomplete = () => resolve(req.result)
    tx.onabort = () => reject(tx.error || Error('Could not save this design.'))
  })
}
export const list = (owner) => query(owner, 'all')
export const get = (owner, id) => query(owner, 'get', id)
export const save = (owner, design) => query(owner, 'put', design)
