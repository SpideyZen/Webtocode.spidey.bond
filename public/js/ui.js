import { icons } from './vendor.js'
export const $ = (q) => document.querySelector(q),
  all = (q) => [...document.querySelectorAll(q)]
export const esc = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export const icon = (name, size = 20) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24">${icons[
    name
  ]
    .map(
      ([tag, attrs]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(attrs)
          .map(([k, v]) => k + '="' + esc(v) + '"')
          .join(' ') +
        '/>',
    )
    .join('')}</svg>`
export const brand = `<a class="brand" href="/"><img src="/assets/images/mark.svg" width="30" height="30" alt="">WebToCode</a>`
export const btn = (label, iconName, id, cls = '') =>
  `<button type="button" class="iconBtn ${cls}" id="${id}" title="${esc(label)}" aria-label="${esc(label)}">${icon(iconName, 18)}</button>`
export const pct = (n) => (Number.isFinite(n) ? n.toFixed(2) + '%' : '—')
export const average = (a) => {
  const l = a.filter(Number.isFinite)
  return l.length ? l.reduce((x, y) => x + y, 0) / l.length : null
}
let timer
export function toast(text) {
  const el = $('#toast')
  el.textContent = text
  el.classList.add('show')
  clearTimeout(timer)
  timer = setTimeout(() => el.classList.remove('show'), 3900)
}
export function modal(title, html) {
  const el = $('#modal')
  el.innerHTML = `<div class="flex"><h2>${esc(title)}</h2>${btn('Close', 'X', 'close')}</div>${html}`
  $('#close').onclick = () => el.close()
  el.onclick = (e) => {
    if (e.target === el && e.clientY < el.getBoundingClientRect().top) el.close()
  }
  el.showModal()
  return el
}
export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    toast('Copied to clipboard')
  } catch {
    modal('Select and copy', `<textarea class="field" readonly>${esc(text)}</textarea>`)
      .querySelector('textarea')
      .select()
  }
}
