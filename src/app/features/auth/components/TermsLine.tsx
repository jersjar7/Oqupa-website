import { Link } from 'react-router-dom'

/**
 * Under the buttons on the "Entra a Oqupa" door (ADR-046 #8), for existing
 * accounts; a new account reached from there gets the terms sheet. The
 * "Crea tu cuenta" door has the terms box instead (clickwrap, 2026-12-12).
 * The app says the same. Legal style: Roboto Serif Italic Light (Brand Deck
 * slide 15, concept C1).
 */
export default function TermsLine() {
  return (
    <p data-testid="terms-line" className="mt-6 text-center font-serif text-sm font-light italic text-text-secondary">
      Al continuar aceptas los{' '}
      <Link to="/terms" className="underline hover:text-text-primary">
        Términos
      </Link>{' '}
      y la{' '}
      <Link to="/privacy" className="underline hover:text-text-primary">
        Política de privacidad
      </Link>{' '}
      de Oqupa.
    </p>
  )
}
