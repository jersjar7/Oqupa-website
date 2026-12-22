/* global process, console */
// WEB-LANDING56: one-off port of the approved landing's stylesheet (landing-56/src/style.css) into the
// website. Every selector is scoped under `.l56` so nothing leaks onto other pages, the keyframes get an
// `l56-` prefix, brand hex values point at the site's tokens, and Gotham / Roboto Serif come from the
// site's own fonts.css instead of a second copy. Usage: node scripts/landing56-scope-css.mjs in.css out.css
import { readFileSync, writeFileSync } from 'node:fs'
import postcss from 'postcss'

const [, , input, output] = process.argv
const css = readFileSync(input, 'utf8')
const root = postcss.parse(css)

const TOKENS = {
  '#3A6A55': 'var(--color-secondary)', '#2E5645': 'var(--color-secondary-hover)', '#FFF9F0': 'var(--color-cream)',
  '#FFCD60': 'var(--color-accent)', '#F59E0B': 'var(--color-boost)', '#F47843': 'var(--color-primary)',
  '#5C5C5C': 'var(--color-ink-secondary)', '#1A1A1A': 'var(--color-ink)', '#E6F4EE': 'var(--oq-bg-end)', '#E96A34': 'var(--color-primary-hover)',
}
const tokenise = (v) => v.replace(/#[0-9a-fA-F]{6}\b/g, (m) => TOKENS[m.toUpperCase()] ?? m)

const frames = new Set()
root.walkAtRules('keyframes', (r) => frames.add(r.params))

const scope = (sel) => sel.split(',').map((s) => {
  s = s.trim()
  if (s === ':root' || s === 'html' || s === 'body') return '.l56'
  if (/^html:has\(/.test(s)) return s.replace('html:has(', 'html:has(.l56 ')
  if (/^(\.calma|\.lista)\b/.test(s)) return '.l56' + s
  return `.l56 ${s}`
}).join(',')

root.walkAtRules('font-face', (r) => { if (!/Barlow/.test(r.toString())) r.remove() })
root.walkRules((rule) => {
  if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return
  rule.selector = scope(rule.selector)
})
root.walkAtRules('keyframes', (r) => { r.params = 'l56-' + r.params })
root.walkDecls((d) => {
  d.value = tokenise(d.value)
  if (/^animation(-name)?$/.test(d.prop)) for (const f of frames) d.value = d.value.replace(new RegExp(`(^|[\\s,])${f}(?=[\\s,;]|$)`, 'g'), `$1l56-${f}`)
})
writeFileSync(output, root.toString())
console.log('scoped', root.nodes.length, 'rules; keyframes:', [...frames].join(', '))
