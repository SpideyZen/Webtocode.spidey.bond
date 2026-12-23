import { activateControls } from './rebuild.js'
import { zipSync, strToU8 } from './vendor.js'
const jsxAttrs = {
  class: 'className',
  for: 'htmlFor',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
  tabindex: 'tabIndex',
  viewbox: 'viewBox',
}
function component(html, interactive) {
  const rootClass = html.match(/<html class="((?:p\d+-)?document)"/)?.[1] || ''
  const lang = html.match(/<html[^>]* lang="([a-z0-9-]+)"/i)?.[1] || 'en'
  const dir = html.match(/<html[^>]* dir="(ltr|rtl|auto)"/)?.[1] || 'auto'
  const t = document.createElement('template')
  t.innerHTML = html.replace(/^[\s\S]*?<body\b/i, '<div').replace(/<\/body>[\s\S]*$/i, '</div>')
  function render(el, depth) {
    if (el.nodeType === 3)
      return el.textContent.trim()
        ? '{' + JSON.stringify(el.textContent) + '}'
        : el.textContent.includes('\n')
          ? '\n' + '  '.repeat(depth)
          : '{" "}'
    if (el.nodeType !== 1) return ''
    const tag = el.localName
    if (
      !/^[a-z][a-z0-9]*$/i.test(tag) ||
      /^(script|iframe|embed|object|base|meta|link|style|form|input)$/i.test(tag)
    )
      return ''
    const attrs = [...el.attributes]
      .map(({ name, value }) => {
        if (!/^[a-z][\w-]*$/i.test(name) || /^(on|style|ref|dangerously)/i.test(name)) return ''
        const key =
          jsxAttrs[name] ||
          (/^(aria-|data-)/.test(name) ? name : name.replace(/-([a-z])/g, (_, x) => x.toUpperCase()))
        if (key === 'hidden' || key === 'open') return ' ' + key
        if (key === 'href')
          value = value
            .replace(/^(?:\.\/)?(page-\d+)\/index\.html/, '/$1')
            .replace(/^(?:\.\.\/)?index\.html$/, '/')
        return ' ' + key + '={' + JSON.stringify(value) + '}'
      })
      .join('')
    return (
      '<' +
      tag +
      attrs +
      (!el.childNodes.length
        ? ' />'
        : '>' + [...el.childNodes].map((e) => render(e, depth + 1)).join('') + '</' + tag + '>')
    )
  }
  const client = interactive ? '"use client";\nimport { useRef, useEffect } from "react";\n' : ''
  const hook = interactive
    ? '  const root=useRef(null);\n  useEffect(() => activate(root.current), []);\n'
    : ''
  const behavior = interactive ? '\nconst activate = ' + activateControls.toString() + ';\n' : ''
  return (
    client +
    'import "./styles.css";\n' +
    behavior +
    '\nexport default function Page() {\n' +
    hook +
    '  return (\n    <div ' +
    (interactive ? 'ref={root} ' : '') +
    'lang="' +
    lang +
    '" dir="' +
    dir +
    '" className="' +
    rootClass +
    ' min-h-screen">\n      ' +
    render(t.content.firstElementChild, 3) +
    '\n    </div>\n  );\n}\n'
  )
}
function linkPages(page, pages, i, next) {
  return page.html.replace(/\bhref="(https:\/\/[^"]+)"/g, (attr, raw) => {
    const [url, hash] = raw.replaceAll('&amp;', '&').split('#')
    const j = pages.findIndex((p) => p.url === url || p.requestedUrl === url)
    if (j < 0) return attr
    let part = ''
    if (hash) {
      let name = hash
      try {
        name = decodeURIComponent(hash)
      } catch {}
      const pair =
        Array.isArray(pages[j].fragments) &&
        pages[j].fragments.find((pair) => Array.isArray(pair) && pair[0] === name)
      if (!pair || typeof pair[1] !== 'string' || !/^(?:p\d+-)?part-\d+$/.test(pair[1])) return attr
      part = '#' + pair[1]
    }
    const path = next
      ? j
        ? '/page-' + (j + 1)
        : '/'
      : (i ? '../' : '') + (j ? 'page-' + (j + 1) + '/' : '') + 'index.html'
    return 'href="' + path + part + '"'
  })
}
export function archive(design, next) {
  const files = {}
  const add = (name, value) => (files[name] = strToU8(value))
  if (next) {
    add(
      'package.json',
      JSON.stringify(
        {
          name: 'webtocode-export',
          private: true,
          scripts: { dev: 'next dev', build: 'next build', start: 'next start' },
          dependencies: {
            next: '^16',
            react: '^19',
            'react-dom': '^19',
            tailwindcss: '^4',
            '@tailwindcss/postcss': '^4',
            postcss: '^8',
          },
        },
        null,
        2,
      ),
    )
    add(
      'app/layout.jsx',
      'import "./tailwind.css";\nexport default function Layout({children}) {return <html lang="en"><body>{children}</body></html>}\n',
    )
    add(
      'app/tailwind.css',
      '@layer theme, base, components, utilities;\n@import "tailwindcss/theme.css" layer(theme);\n@import "tailwindcss/utilities.css" layer(utilities);\nbody {margin:0}\n',
    )
    add('postcss.config.mjs', 'export default {plugins:{"@tailwindcss/postcss":{}}};\n')
  }
  design.pages.forEach((page, i) => {
    const folder = (next ? 'app/' : '') + (i ? 'page-' + (i + 1) + '/' : '')
    let html = linkPages(page, design.pages, i, next)
    const interactive =
      /<(?:button|[a-z][^>]*\brole="(?:button|tab)")[^>]*\baria-controls="/i.test(html) || page.controls > 0
    if (next) {
      add(folder + 'page.jsx', component(html, interactive))
      add(folder + 'styles.css', page.code)
    } else {
      if (interactive) {
        const script = '<script defer src="interactions.js"></script>'
        html = html.includes('</head>') ? html.replace('</head>', '  ' + script + '\n</head>') : html + script
        add(folder + 'interactions.js', '(' + activateControls.toString() + ')(document);\n')
      }
      add(folder + 'index.html', html)
      add(folder + 'style.css', page.code)
    }
  })
  return zipSync(files, { level: 6 })
}
export function download(design, next = false) {
  const blob = new Blob([archive(design, next)], { type: 'application/zip' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = new URL(design.url).hostname + (next ? '-nextjs' : '') + '.zip'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
