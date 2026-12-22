// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

/**
 * PE-10 (ADR-096, Jerson 2026-12-18): Oqupa opens to all of Peru, so no
 * on-screen sentence may still say it is Piura-only. This lists every place in
 * the website's source that still says «Piura» (outside comments) and why it
 * stays. A new «Piura» fails here until someone justifies it; a justified one
 * that goes away fails too, so the list stays honest.
 */
const ROOT = resolve(__dirname, '../../..')

/** file -> { text that must appear on the line : why it stays } */
const JUSTIFIED: Record<string, Record<string, string>> = {
  // Data, not sentences.
  'src/lib/map/piuraDistricts.ts': { Piura: 'the official list of Piura districts' },
  'src/lib/districtCodes.ts': { Piura: 'official district codes' },
  'src/lib/map/peruPlaces.ts': { PIURA: 'the code PE20, Piura first in the lists, the default frame' },
  'src/app/features/analytics/usePlaceNames.ts': { PIURA: 'the code PE20 and the fallback to Piura\'s outlines', "Piura's list": 'a code remark inside a catch' },
  'src/app/features/analytics/mapRows.ts': { Piura: 'names of Piura provinces (data)' },
  'src/app/features/inmobiliaria/lib/officialDistricts.ts': { Piura: 'province order: Piura first (the default)' },
  'src/lib/constants.ts': { 'Departamento de Piura': 'the name of Piura\'s boundary layer (the switch-off fence)' },
  'src/lib/map/addressSearch.ts': { Piura: 'the old Piura box of the address search, kept for peruWide off' },
  // WEB-LANDING56: the 3D landing's own words. «Oqupa empezó en Piura. Hoy puedes publicar desde cualquier lugar del Perú.» is the Peru-wide line;
  // the rest are the labelled examples («de ejemplo»): a house, a chat and an asesor in Piura, where the example map is drawn.
  'src/app/features/landing56/engine/markup.html': { 'en Piura': 'the Peru-wide banner line and the labelled example house, chat and asesor' },
  // Team-only or developer pages, never public.
  'src/app/features/plan/planContent.ts': { Piura: 'the team\'s internal plan page, in English (equipo)' },
  'src/pages/ComponentsPage.tsx': { Piura: 'developer component gallery samples' },
  'src/lib/designTokens.ts': { 'Casas en Piura': 'sample text of the developer type scale' },
  'src/pages/TuPaginaPreviewPage.tsx': { Piura: 'a made-up inmobiliaria\'s own sample text (a Piura company)' },
  'src/pages/TermsPage.tsx': { 'catálogo de propiedades de Piura': 'the search snippet of the Términos page. Touching this file would change its «Última actualización» date (taken from git) though the terms are unchanged, so it waits for the next real change to the terms' },
  // Facts: Piura IS the answer.
  'src/lib/map/peruFence.ts': { 'Oqupa empezó en Piura': 'the drawn empty-place line B41/A28: where Oqupa began' },
  'src/lib/peruWords.ts': { Piura: 'the banner says where Oqupa began; the others are the switch-off wording' },
  'src/lib/exploreEmptyState.ts': { 'Estamos empezando en Piura': 'peruWide off; on, the drawn empty-place line' },
  'src/app/features/help/articles.es.json': { 'vuelve a Piura': 'Piura is the default view (drawn A1/A3)' },
  'src/pages/LandingPage.tsx': { addressLocality: 'the company is based in Piura, Perú' },
  'src/pages/ExplorePage.tsx': { "Piura's current size": 'a code remark inside JSX' },
  // Switch-off path only.
  'src/lib/map/departamentoBorder.ts': { OUTSIDE_PIURA: 'the switch-off fence message; on, «fuera del Perú»' },
  'src/app/features/listings/components/LocationPicker.tsx': { 'departamento de Piura': 'the switch-off branch of a ternary; on, «fuera del Perú»' },
  'src/app/features/analytics/components/PlacesMap.tsx': { Piura: 'the old Piura-only places card; peruWide on shows PlacesNational' },
  'src/app/features/analytics/components/GeneralTab.tsx': { Piura: 'fallback name while the departamento list loads' },
  'src/app/features/analytics/components/MapTab.tsx': { Piura: 'fallback name while the departamento list loads' },
  'src/app/features/analytics/components/MarketTab.tsx': { Piura: 'fallback name while the departamento list loads' },
  'src/app/features/analytics/components/PlacesNational.tsx': { Piura: 'fallback name while the departamento list loads' },
  'src/app/features/analytics/pe08Rows.ts': { Piura: 'name of PE20 before the departamento list loads' },
  'src/app/features/ownerReport/report.ts': { Piura: 'fallback name of the frame when the list is unread' },
  'src/app/features/inmobiliaria/components/DistrictPickerMap.tsx': { Piura: 'aria-label of the Piura map when names are not loaded (switch off)' },
}

const SKIP_DIRS = new Set(['node_modules', '__tests__', 'data', 'assets'])
const walk = (dir: string, out: string[] = []): string[] => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) { if (!SKIP_DIRS.has(name)) walk(p, out) }
    else if (/\.(tsx?|json|html)$/.test(name) && !/\.test\./.test(name)) out.push(p)
  }
  return out
}

function piuraLines(file: string): string[] {
  return readFileSync(file, 'utf8').split('\n').filter((l) => {
    if (/^\s*(\/\/|\*|\/\*|\{?\/\*)/.test(l) || /^\s*import /.test(l)) return false
    const code = l.replace(/\s\/\/ .*$/, '')
    return /\bPiura\b|\bPIURA\b/.test(code)
  })
}

describe('PE-10: every «Piura» left in the website source is justified', () => {
  const files = [...walk(join(ROOT, 'src')), join(ROOT, 'index.html')]
  const found = new Map<string, string[]>()
  for (const f of files) {
    const lines = piuraLines(f)
    if (lines.length) found.set(relative(ROOT, f), lines)
  }

  it('lists nothing unjustified', () => {
    const loose: string[] = []
    for (const [file, lines] of found) {
      const rules = Object.keys(JUSTIFIED[file] ?? {})
      for (const l of lines) if (!rules.some((k) => l.includes(k))) loose.push(`${file}: ${l.trim()}`)
    }
    expect(loose).toEqual([])
  })

  it('every justification still applies', () => {
    const stale: string[] = []
    for (const [file, rules] of Object.entries(JUSTIFIED))
      for (const k of Object.keys(rules))
        if (!(found.get(file) ?? []).some((l) => l.includes(k))) stale.push(`${file}: ${k}`)
    expect(stale).toEqual([])
  })
})
