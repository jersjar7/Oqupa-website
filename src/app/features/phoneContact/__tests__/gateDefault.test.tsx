// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// VAR-08 hostile review #5: the fallback gate (webAccount off) must not say
// «Tu número nunca aparece en público.» twice when the drawn body already does.
vi.mock('@/app/features/entrar/webAccount', () => ({ useWebAccount: () => false }))
import { ContactSignIn } from '@/app/features/contact/signInSeam'

afterEach(cleanup)
describe('fallback contact gate', () => {
  it('says the number line once', () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
    render(
      <MemoryRouter>
        <ContactSignIn open title="Entra para contactar" body="Así Lucía sabe quién le escribe. Tu número nunca aparece en público." returnTo="/x" onClose={vi.fn()} />
      </MemoryRouter>,
    )
    expect(screen.getAllByText(/nunca aparece en público/)).toHaveLength(1)
  })
})
