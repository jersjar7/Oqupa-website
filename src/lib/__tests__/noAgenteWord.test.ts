// WORD-01 (Jerson, 2026-12-18): «We use the word agente which now needs to be
// replaced by the word asesor.» No user-facing Spanish text on the website says
// «agente / agentes». Allowed, and only these:
//   - the Ministerio de Vivienda's own register, «Registro del Agente Inmobiliario»
//     (an official name) and its web address;
//   - «agentes de inteligencia artificial» in the Terms (AI agents, another meaning);
//   - the Terms' section anchor «agentes» (a link that already exists).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

const ROOT = join(__dirname, '..', '..')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return name === '__tests__' || name === '__fixtures__' ? [] : walk(full)
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [full] : []
  })
}

describe('WORD-01: the word «agente» is gone from user-facing text', () => {
  it('no string in src/ says «agente» or «agentes» (official MVCS name excepted)', () => {
    const offenders: string[] = []
    for (const file of walk(ROOT)) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(line)) return // comments
        const shown = line
          .replace(/registro del agente inmobiliario/gi, '')
          .replace(/agenteinmobiliario\.vivienda\.gob\.pe/g, '')
          .replace(/agentes de inteligencia/g, '')
          .replace(/\['agentes',/g, '')
          .replace(/<Section id="agentes"/g, '')
        if (/\bagentes?\b/i.test(shown)) offenders.push(`${file.slice(ROOT.length + 1)}:${i + 1}: ${line.trim()}`)
      })
    }
    expect(offenders).toEqual([])
  })
})
