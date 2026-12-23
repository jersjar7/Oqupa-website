import { describe, expect, it } from 'vitest'
import {
  AI_CONNECTION_STATES,
  isAiConnectionState,
  providerLogo,
  providerName,
  teamStateOf,
} from '../aiConnectionWords'
import catalogue from '../../../../lib/notification-catalogue.json'
import { notificationPath } from '../../../../lib/notificationPath'

describe('AI-07 connection words', () => {
  it('has the ten drawn states with their labels', () => {
    expect(Object.keys(AI_CONNECTION_STATES)).toHaveLength(10)
    expect(AI_CONNECTION_STATES.role_changed.label).toBe('Cambió tu rol')
    expect(AI_CONNECTION_STATES.suspended.label).toBe('Cuenta suspendida')
    expect(AI_CONNECTION_STATES.provider_unavailable.label).toBe('Proveedor no disponible')
    expect(AI_CONNECTION_STATES.reauth_needed.label).toBe('Volver a autorizar')
    for (const s of Object.values(AI_CONNECTION_STATES)) {
      expect(s.label.length).toBeGreaterThan(0)
      expect(s.line.length).toBeGreaterThan(0)
    }
  })

  it('knows a state from a string the server sent', () => {
    expect(isAiConnectionState('role_changed')).toBe(true)
    expect(isAiConnectionState('toString')).toBe(false)
    expect(isAiConnectionState(undefined)).toBe(false)
  })

  it('names providers in plain text and has no logo until V-05', () => {
    expect(providerName('claude')).toBe('Claude')
    expect(providerName('chatgpt')).toBe('ChatGPT')
    expect(providerName('other')).toBe('Otra IA compatible')
    expect(providerName('whatever')).toBe('Otra IA compatible')
    for (const p of ['claude', 'chatgpt', 'other', 'whatever', undefined]) expect(providerLogo(p)).toBeNull()
  })

  it('shows the administradora «Revocada» where the person sees «Cambió tu rol»', () => {
    expect(teamStateOf('role_changed')).toBe('revoked')
    expect(teamStateOf('paused')).toBe('paused')
  })

  it('both AI-07 notifications are in the catalogue copy and open the notifications page', () => {
    const types = (catalogue as { types: { type: string }[] }).types.map((t) => t.type)
    expect(types).toContain('aiConnectionRoleChanged')
    expect(types).toContain('aiConnectionByAdmin')
    expect(notificationPath('aiConnectionRoleChanged', {})).toBe(notificationPath('aiConnectionByAdmin', {}))
  })
})
