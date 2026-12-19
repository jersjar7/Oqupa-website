// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { agentHelpOffer } from '../agentHelp'

/**
 * Agents are approved by the Oqupa team; nobody checks their identity, licence
 * or experience (terms, 2026-11-28). So no screen calls an agent "verificado".
 * PRODUCT-FACTS "Never claim": say "Agentes aprobados por el equipo de Oqupa".
 */
const FILES = [
  'src/lib/agentHelp.ts',
  'src/app/features/realtor/pages/RealtorRegistrationPage.tsx',
  'src/app/features/leads/pages/InterestedAgentsPage.tsx',
  'src/app/features/profile/pages/ProfilePage.tsx',
  'src/app/features/dashboard/pages/DashboardPage.tsx',
  'src/app/features/admin/pages/AdminApplicationsPage.tsx',
]
const source = FILES.map((f) => readFileSync(resolve(__dirname, '../../..', f), 'utf8')).join('\n')

describe('Agent wording', () => {
  it.each([
    'asesores verificados',
    'asesor verificado',
    'inmobiliarios verificados',
    'inmobiliario verificado',
    'Asesores verificados',
    'Asesor verificado',
    "'Verificado'",
    '>Verificado<',
  ])('never says "%s"', (word) => {
    expect(source).not.toContain(word)
  })

  it('the help offer says the Oqupa team approves agents', () => {
    expect(agentHelpOffer(false)).toMatch(/^Asesores aprobados por el equipo de Oqupa podrán ofrecerte ayuda para vender/)
    expect(agentHelpOffer(true)).toMatch(/ayuda para alquilar tu propiedad/)
  })
})
