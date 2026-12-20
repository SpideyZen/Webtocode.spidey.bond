import { zipSync, strToU8 } from './vendor.js'
const jsxAttrs = {
  class: 'className',
  for: 'htmlFor',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
  tabindex: 'tabIndex',
  viewbox: 'viewBox',
}
function component(html) {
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
  return (
    'import "./styles.css";\n\nexport default function Page() {\n  return (\n    <div className="relative min-h-screen">\n      ' +
    render(t.content.firstElementChild, 3) +
    '\n    </div>\n  );\n}\n'
  )
}
function linkPages(page, pages, i, next) {
  let value = page.html
  pages.forEach((p, j) => {
    const path = next
      ? j
        ? '/page-' + (j + 1)
        : '/'
      : (i ? '../' : '') + (j ? 'page-' + (j + 1) + '/' : '') + 'index.html'
    value = value.replaceAll('href="' + p.url.replaceAll('&', '&amp;') + '"', 'href="' + path + '"')
  })
  return value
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
    const html = linkPages(page, design.pages, i, next)
    if (next) {
      add(folder + 'page.jsx', component(html))
      add(folder + 'styles.css', page.code)
    } else {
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
