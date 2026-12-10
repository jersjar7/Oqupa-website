import { useEffect, useState } from 'react'
import {
  COLOUR_TOKENS,
  CONCEPT_TYPE_STYLES,
  SITE_TYPE_STYLES,
  RADIUS_TOKENS,
  SPACING_TOKENS,
  SHADOW_TOKENS,
  type TypeStyle,
} from '@/lib/designTokens'

/**
 * /tokens — every design token, as the browser actually resolves it
 * (build-plan UI-01). Built on staging and in local development only; the
 * route and this chunk do not exist in the production build (App.tsx).
 *
 * Each colour shows the value read back from the live CSS variable next to
 * the expected one, so a token that failed to load says so on screen.
 */
function useLiveValues(variables: string[]): Record<string, string> {
  const [values, setValues] = useState<Record<string, string>>({})
  useEffect(() => {
    const style = getComputedStyle(document.documentElement)
    const next: Record<string, string> = {}
    for (const v of variables) next[v] = style.getPropertyValue(v).trim()
    setValues(next)
    // The list is static; read once after mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return values
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="font-serif font-normal text-h2 mb-4">{title}</h2>
      {children}
    </section>
  )
}

function TypeRow({ style }: { style: TypeStyle }) {
  return (
    <li className="bg-white rounded-card shadow-card p-4 flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-sans font-medium uppercase text-label text-ink-secondary">{style.name}</span>
        {style.isNew && <NewMark />}
        <span className="text-small text-ink-secondary">{style.spec}</span>
      </div>
      <p className={style.className}>{style.sample}</p>
      <code className="text-small text-ink-secondary break-all">{style.className}</code>
    </li>
  )
}

function NewMark() {
  return (
    <span className="inline-flex items-center h-6 px-2 rounded-full bg-green-soft text-green-d font-sans font-bold uppercase text-[11.5px] tracking-[0.6px]">
      Nuevo
    </span>
  )
}

export default function TokensPage() {
  const live = useLiveValues(COLOUR_TOKENS.map((t) => `--color-${t.name}`))

  return (
    <main className="min-h-screen bg-cream text-ink px-gutter-phone md:px-gutter-web lg:px-gutter-web-lg py-8 max-w-[1200px] mx-auto">
      <h1 className="font-serif font-normal text-h1">Tokens de diseño</h1>
      <p className="text-body text-ink-secondary mt-2 max-w-[640px]">
        Cada color, estilo de texto, radio, sombra y espacio del sitio. Solo existe en staging y en desarrollo.
      </p>

      <Section title="Colores">
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {COLOUR_TOKENS.map((t) => {
            const resolved = (live[`--color-${t.name}`] ?? '')
              .toUpperCase()
              .replace(/^#([0-9A-F])([0-9A-F])([0-9A-F])$/, '#$1$1$2$2$3$3')
            const mismatch = resolved !== '' && !resolved.startsWith('VAR(') && resolved !== t.hex.toUpperCase()
            return (
              <li key={t.name} className="bg-white rounded-card shadow-card p-3 flex gap-3 items-start">
                <div className={`${t.swatch} size-tap rounded-chip shrink-0 border border-border`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-sans font-bold text-body">{t.name}</span>
                    {t.isNew && <NewMark />}
                  </div>
                  <div className="font-sans text-small">
                    {t.hex}
                    {t.concept && <span className="text-ink-secondary"> · concepto: {t.concept}</span>}
                    {t.aliasOf && <span className="text-ink-secondary"> · = {t.aliasOf}</span>}
                  </div>
                  <div className="text-small text-ink-secondary">{t.use}</div>
                  {mismatch && (
                    <div className="text-small text-error-strong">El navegador lee {resolved}</div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </Section>

      <Section title="Tipografía del concepto">
        <ul className="flex flex-col gap-3">
          {CONCEPT_TYPE_STYLES.map((s) => <TypeRow key={s.name} style={s} />)}
        </ul>
      </Section>

      <Section title="Tipografía actual del sitio">
        <ul className="flex flex-col gap-3">
          {SITE_TYPE_STYLES.map((s) => <TypeRow key={s.name} style={s} />)}
        </ul>
      </Section>

      <Section title="Radios">
        <ul className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {RADIUS_TOKENS.map((r) => (
            <li key={r.variable} className="flex flex-col gap-2">
              <div className={`${r.className} h-24 bg-green-soft border border-green-soft2`} />
              <span className="font-sans font-bold text-body">{r.className} · {r.value}</span>
              <span className="text-small text-ink-secondary">concepto: {r.concept} · {r.use}</span>
            </li>
          ))}
          <li className="flex flex-col gap-2">
            <div className="rounded-full h-12 bg-green-soft border border-green-soft2" />
            <span className="font-sans font-bold text-body">rounded-full</span>
            <span className="text-small text-ink-secondary">Píldoras y avatares</span>
          </li>
        </ul>
      </Section>

      <Section title="Sombras">
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {SHADOW_TOKENS.map((s) => (
            <li key={s.variable} className={`${s.className} bg-white rounded-card p-4`}>
              <span className="font-sans font-bold text-body">{s.className}</span>
              <div className="text-small text-ink-secondary">concepto: {s.concept} · {s.use}</div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Espacios">
        <p className="text-small text-ink-secondary mb-3">La cuadrícula es de 4 px: p-1 = 4 px, p-5 = 20 px.</p>
        <ul className="flex flex-col gap-3">
          {SPACING_TOKENS.map((s) => (
            <li key={s.variable} className="flex items-center gap-4">
              <div className={`${s.className} h-12 bg-secondary rounded-chip shrink-0`} />
              <div>
                <span className="font-sans font-bold text-body">{s.variable} · {s.value}</span>
                <div className="text-small text-ink-secondary">{s.use}</div>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className="min-h-tap px-6 rounded-full bg-secondary text-white font-sans font-bold uppercase text-button">
            Contactar
          </button>
          <button type="button" className="min-h-tap px-6 rounded-full bg-primary text-white font-sans font-bold uppercase text-button">
            Publicar
          </button>
          <button type="button" className="min-h-tap px-6 rounded-full bg-green-soft text-green-d font-sans font-bold uppercase text-button">
            Guardar
          </button>
        </div>
      </Section>
    </main>
  )
}
