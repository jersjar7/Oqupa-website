import { useEffect, useState } from 'react'
import { Button, Card } from '@/app/components/ui'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { P, Section, UL } from '@/pages/legal/LegalLayout'
import { acceptTerms, downloadCopy, loadTerms, type Acceptance, type Block, type Terms } from './privacyService'

// AS-12 — la asistente's controller–processor terms and the copy of his data
// (platform spec 06 §15). The words come from the server (the same file whose
// hash his acceptance records), so the page can never show one text and
// record another. Staging only for now: the text is provisional (LEG-B).

export const COPY = {
  pageTitle: 'La asistente: tus datos',
  accept: 'ACEPTO Y AUTORIZO',
  acceptLead: 'Al aceptar, usted autoriza a los subencargados de la sección 7 y el flujo transfronterizo de la sección 9.',
  newVersion: 'Estos términos cambiaron desde que los aceptaste. Revísalos y vuelve a aceptarlos.',
  copyTitle: 'Tu copia',
  copyText: 'Descarga en un archivo todo lo que la asistente guarda de tu cuenta: tus chats, su memoria, tu configuración y tus contadores.',
  copyButton: 'DESCARGAR MI COPIA',
  copyDone: 'Tu copia se descargó.',
}

const DATE = new Intl.DateTimeFormat('es-PE', {
  day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Lima',
})

function acceptedLine(a: Acceptance): string {
  const at = a.acceptedAt ? DATE.format(new Date(a.acceptedAt)) : null
  return at ? `Aceptaste estos términos el ${at}.` : 'Aceptaste estos términos.'
}

function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) =>
        b.type === 'p' ? (
          <P key={i}>{b.text}</P>
        ) : (
          <UL key={i}>
            {b.items.map((item, j) => (
              <li key={j}>{item}</li>
            ))}
          </UL>
        ),
      )}
    </>
  )
}

function saveFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function AsistentePrivacyPage() {
  useSetPageMeta({ title: COPY.pageTitle })
  const [terms, setTerms] = useState<Terms | null>(null)
  const [acceptance, setAcceptance] = useState<Acceptance | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [accepting, setAccepting] = useState(false)
  const [copying, setCopying] = useState(false)
  const [copyNote, setCopyNote] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    loadTerms().then((r) => {
      if (!live) return
      if (r.ok) {
        setTerms(r.terms)
        setAcceptance(r.acceptance)
      } else setError(r.message)
    })
    return () => {
      live = false
    }
  }, [])

  const onAccept = async () => {
    if (!terms) return
    setAccepting(true)
    setError(null)
    const r = await acceptTerms(terms)
    setAccepting(false)
    if (r.ok) setAcceptance(r.acceptance)
    else setError(r.message)
  }

  const onCopy = async () => {
    setCopying(true)
    setCopyNote(null)
    const r = await downloadCopy()
    setCopying(false)
    if (!r.ok) {
      setCopyNote(r.message)
      return
    }
    const day = new Date().toISOString().slice(0, 10)
    saveFile(`oqupa-asistente-copia-${day}.json`, JSON.stringify(r.copy, null, 2))
    setCopyNote(COPY.copyDone)
  }

  const current = !!(acceptance && acceptance.current)

  return (
    <div className="mx-auto max-w-[760px] pb-16">
      {error && (
        <p role="alert" className="mb-4 font-sans text-base text-error">
          {error}
        </p>
      )}

      <Card padding="md" className="mb-6">
        <h2 className="font-serif text-[22px] font-normal leading-[28px] text-text-primary">{COPY.copyTitle}</h2>
        <p className="mt-2 font-sans text-base text-text-primary">{COPY.copyText}</p>
        <div className="mt-4">
          <Button variant="outline" isLoading={copying} onClick={onCopy}>
            {COPY.copyButton}
          </Button>
        </div>
        {copyNote && (
          <p role="status" className="mt-3 font-sans text-sm text-text-secondary">
            {copyNote}
          </p>
        )}
      </Card>

      {terms && (
        <article className="font-serif text-base font-light leading-[25px] text-text-primary [overflow-wrap:anywhere]">
          <p className="inline-block rounded-full bg-yellow-soft px-3 py-1 font-sans text-sm font-medium uppercase tracking-wide text-ink">
            {terms.marker}
          </p>
          <h1 className="mt-4 font-serif text-[28px] font-normal leading-[34px] text-text-primary">{terms.title}</h1>
          <Blocks blocks={terms.intro} />
          <div className="mt-8 space-y-10">
            {terms.sections.map((s, i) => (
              <Section key={s.heading} id={`parte-${i + 1}`} title={s.heading}>
                <Blocks blocks={s.blocks} />
              </Section>
            ))}
          </div>

          <Card padding="md" className="mt-10 font-sans">
            {current && acceptance ? (
              <p role="status" className="text-base text-text-primary">
                {acceptedLine(acceptance)}
              </p>
            ) : (
              <>
                {acceptance && !acceptance.current && <p className="mb-3 text-base text-text-primary">{COPY.newVersion}</p>}
                <p className="text-base text-text-primary">{COPY.acceptLead}</p>
                <div className="mt-4">
                  <Button variant="main" isLoading={accepting} onClick={onAccept}>
                    {COPY.accept}
                  </Button>
                </div>
              </>
            )}
          </Card>
        </article>
      )}
    </div>
  )
}
