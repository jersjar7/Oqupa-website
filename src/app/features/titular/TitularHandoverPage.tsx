import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '@/app/components/ui/Button'
import { Spinner } from '@/app/components/ui'
import { limaDateWords } from '@/app/features/ajustes/heirWords'
import { acceptHandover, previewHandover, type HandoverAnswer } from './titularHandoverService'

/**
 * ACC-12 — "Carla te eligió como titular": the heir a titular named accepts
 * here (the link in her notice). She types the company's RUC (the review
 * agency has none) and ACEPTAR; she becomes administrador and titular and the
 * titular's account is deleted at once. The card for the plan waits for
 * Negocio's card payments (PAY-02). Behind `titularExit` (the server refuses
 * otherwise and the page says so).
 */
export default function TitularHandoverPage() {
  const [facts, setFacts] = useState<HandoverAnswer | null>(null)
  const [ruc, setRuc] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    void previewHandover().then((a) => { if (live) setFacts(a) })
    return () => { live = false }
  }, [])

  async function accept() {
    if (busy) return
    setBusy(true)
    setError(null)
    const a = await acceptHandover(ruc)
    setBusy(false)
    if (a.status === 'refused') setError(a.message)
    else setFacts(a)
  }

  if (!facts) return <div className="flex min-h-[40vh] items-center justify-center"><Spinner size="lg" /></div>

  return (
    <div className="mx-auto w-full max-w-[560px] px-4 pb-16 pt-6 sm:px-6">
      <h1 className="font-serif text-[28px] font-normal text-ink">Titular de la inmobiliaria</h1>
      {facts.status === 'refused' && <p className="mt-4 font-sans text-base text-ink">{facts.message}</p>}
      {facts.status === 'accepted' && (
        <div className="mt-4 rounded-2xl border border-border bg-white px-5 py-4">
          <p role="status" className="font-sans text-base text-ink">Ahora eres titular de {facts.inmName}.</p>
          <Link to="/app" className="mt-3 inline-flex min-h-11 items-center font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover">Ir a tu inmobiliaria</Link>
        </div>
      )}
      {facts.status === 'ok' && (
        <div className="mt-4 rounded-2xl border border-border bg-white px-5 py-4">
          <p className="font-sans text-base text-ink">
            {facts.fromName} te eligió como titular de {facts.inmName}. Al aceptar, serás titular.
          </p>
          {facts.deleteAt !== null && (
            <p className="mt-2 font-sans text-[15px] leading-[21px] text-ink-secondary">Puedes aceptar hasta el {limaDateWords(facts.deleteAt)}.</p>
          )}
          {facts.needsRuc && (
            <label className="mt-4 block">
              <span className="font-sans text-sm font-medium uppercase tracking-wide text-ink-secondary">RUC de {facts.inmName}</span>
              <input
                inputMode="numeric"
                autoComplete="off"
                maxLength={11}
                placeholder="11 dígitos"
                value={ruc}
                onChange={(e) => setRuc(e.target.value.replace(/\D/g, ''))}
                className="mt-1 block h-12 w-full rounded-xl border border-border bg-white px-3 font-sans text-base text-ink focus:border-secondary focus:outline-none"
              />
            </label>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-error-strong">{error}</p>}
          <div className="mt-5">
            <Button
              type="button"
              variant="main"
              className="w-full sm:w-auto"
              onClick={() => void accept()}
              isLoading={busy}
              disabled={busy || (facts.needsRuc && ruc.length !== 11)}
              reason={facts.needsRuc && ruc.length !== 11 && !busy ? 'Escribe los 11 dígitos del RUC' : undefined}
            >
              Aceptar
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
