// @vitest-environment jsdom
// ADR-111 (Jerson approved): the page says what an asesor's own connected AI may read.
import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import PrivacyPage from '../PrivacyPage'

describe('PrivacyPage — an asesor\'s own AI assistant', () => {
  it('says it may read the last message of a waiting chat, without phones, only for a draft she reviews', () => {
    const { container } = render(<MemoryRouter><PrivacyPage /></MemoryRouter>)
    const text = container.textContent!.replace(/\s+/g, ' ')
    expect(text).toMatch(/Si un asesor conecta su propio asistente de IA \(ChatGPT o Claude\), ese asistente puede leer el último mensaje del chat de un comprador que espera respuesta, sin números de teléfono, solo para preparar un borrador que ella revisa\. Oqupa nunca le permite enviar mensajes\./)
  })
})
