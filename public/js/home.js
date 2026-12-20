const $ = (q) => document.querySelector(q),
  all = (q) => [...document.querySelectorAll(q)]
const params = new URLSearchParams(location.search)
if (params.has('code') || params.has('error_description') || location.hash.includes('access_token=')) {
  location.replace('/sign-in' + location.search + location.hash)
}
const toggle = $('.header-row-5')
const nav = document.createElement('nav')
nav.className = 'mobile-links'
nav.hidden = true
nav.id = 'mobile-navigation'
toggle.setAttribute('aria-controls', nav.id)
for (const a of [...all('.header-link'), $('.account-sign-in'), $('.link-3')]) {
  const link = document.createElement('a')
  link.href = a.href
  link.textContent = a.textContent.trim()
  nav.append(link)
}
document.body.append(nav)
function showMenu(on) {
  nav.hidden = !on
  toggle.setAttribute('aria-expanded', on)
}
document.addEventListener('click', (e) => showMenu(toggle.contains(e.target) && nav.hidden))
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !nav.hidden) {
    showMenu(false)
    toggle.focus()
  }
  if (['Enter', ' '].includes(e.key) && e.target.matches('[role=button]')) {
    e.preventDefault()
    e.target.click()
  }
})
const faqs = all('.stack-70')
const plus = $('.row-16').cloneNode(true),
  minus = $('.row-15').cloneNode(true)
faqs.forEach(
  (item) =>
    (item.onclick = () => {
      const open = item.getAttribute('aria-expanded') === 'false'
      for (const question of faqs) {
        const show = question === item && open
        question.setAttribute('aria-expanded', show)
        question.lastElementChild.className = 'stack ' + (show ? 'stack-72' : 'stack-stack-72')
        question.querySelector('.row-14').lastElementChild.replaceWith((show ? minus : plus).cloneNode(true))
      }
    }),
)
const features = all('.hood-item'),
  views = all('.hood-view')
features.forEach(
  (el) =>
    (el.querySelector('button').onclick = () => {
      features.forEach((item, i) => {
        const open = el === item
        const btn = item.querySelector('button')
        btn.setAttribute('aria-expanded', open)
        btn.className = 'card-button card-button-' + (open ? 2 : 3)
        btn.querySelector('span').classList.toggle('card-label-2', !open)
        btn.querySelector('i').className = 'card-shape card-shape-' + (open ? 3 : 5)
        item.querySelector('.hood-more').className = 'hood-more hood-more-' + (open ? 2 : 3)
        views[i].className = 'hood-view hood-view-' + (open ? 2 : 3)
      })
    }),
)
const input = $('.ready-grow-input')
input.required = true
$('.ready-grow-form').onsubmit = (e) => {
  e.preventDefault()
  sessionStorage.setItem('wtc-address', input.value.trim())
  location.assign('/account')
}
const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
const nodes = []
while (walker.nextNode()) {
  const n = walker.currentNode
  if (/[\u0980-\u09ff]/.test(n.nodeValue)) nodes.push([n, n.nodeValue])
}
let en
async function language(lang) {
  if (lang === 'en' && !en) en = await (await fetch('/js/en.json')).json()
  document.documentElement.lang = lang
  localStorage.setItem('wtc-lang', lang)
  for (const [n, v] of nodes)
    n.nodeValue = lang === 'en' && en[v.trim()] ? v.replace(v.trim(), en[v.trim()]) : v
  for (const btn of all('.lang-switch button')) {
    btn.setAttribute('aria-pressed', btn.lang === lang)
    btn.className = 'header-button header-button-' + (btn.lang === lang ? '2' : '3')
  }
  input.placeholder = lang === 'en' ? 'Paste a page address' : 'পেজের লিংক দিন'
  toggle.setAttribute('aria-label', lang === 'en' ? 'Menu' : 'মেনু')
  if (localStorage.getItem('wtc-auth')) {
    for (const link of all('a[href*="/sign-in?mode=sign-in"],a[data-dashboard]')) {
      link.dataset.dashboard = 'true'
      link.href = '/account'
      link.textContent = lang === 'en' ? 'Dashboard' : 'ড্যাশবোর্ড'
    }
  }
  document.title =
    lang === 'en'
      ? 'WebToCode — Turn any website into clean code'
      : 'WebToCode — যেকোনো ওয়েবসাইট বদলে যাক ক্লিন কোডে'
}
all('.lang-switch button').forEach((b) => (b.onclick = () => language(b.lang)))
language(localStorage.getItem('wtc-lang') === 'en' ? 'en' : 'bn')
