// DISC-10 — Libro de Reclamaciones on the website (platform spec 14, ADR-068).
// Open to anyone: no account (draft Reglamento, RM 244-2026-PCM). Files
// through `fileReclamo`; the server is the authority on every field.
// Concept: w-x-libro, w-x-libro-done (computer), m-w-libro, m-w-libro-2,
// m-w-libro-done (phone).
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, BookOpen, Check, ChevronDown, Printer } from 'lucide-react'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { Button, Checkbox, ChoiceGroup, FilterChip, SegmentedControl, TextField } from '@/app/components/ui'
import { FIELD_FOCUS } from '@/app/components/ui/states'
import {
  DEFINITIONS, DOCUMENT_LABELS, EMPTY_FORM, LIBRO_SWITCH, NOTICES, NOT_AVAILABLE, PROVIDER_EMAIL, RUC_PENDING,
  SECTION_TITLES, TOPICS, copySections, formFieldFor, limaToday, longDate, providerFrom, toHoja, validateForm,
  type ClaimType, type Currency, type DocumentType, type FormErrors, type FormField, type Hoja, type LibroForm,
  type Provider, type Receipt,
} from '@/app/features/libro/libroModel'
import { fileReclamo, newRequestId, readProvider } from '@/app/features/libro/libroService'


const LABEL = 'font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary'
// The same "(OPCIONAL)" as the text fields' labels.
const OPTIONAL = ' (opcional)'

// Order of the fields on the page: the first one with an error takes focus.
const FIELD_ORDER: FormField[] = [
  'type', 'name', 'documentType', 'documentNumber', 'email', 'address', 'phone', 'guardianName', 'guardianEmail',
  'topic', 'amount', 'detail', 'request',
]

function ErrorLine({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="flex items-start gap-1.5 font-sans text-[14px] leading-[19px] text-error-strong">
      <AlertCircle aria-hidden="true" className="mt-px h-4 w-4 shrink-0 text-error" />
      <span>{children}</span>
    </p>
  )
}

/** A long answer, with the text field's look (UI-03 b-w-inputs). */
function TextArea({
  label, value, onChange, error, rows, optional = false, inputRef, maxLength, placeholder, tallOnWide = false,
}: {
  label: string; value: string; onChange: (v: string) => void; error?: string; rows: number; optional?: boolean
  inputRef?: (el: HTMLTextAreaElement | null) => void; maxLength: number; placeholder?: string
  /** About 8 lines on a computer, so the two columns end together. */
  tallOnWide?: boolean
}) {
  const id = useId()
  return (
    <div className="flex w-full flex-col gap-1.5">
      <label htmlFor={id} className={LABEL}>{label}{optional && OPTIONAL}</label>
      <div className={`rounded-chip bg-white px-3.5 py-3 transition-shadow ${error ? 'inset-ring-2 inset-ring-error' : `inset-ring-1 inset-ring-separator hover:inset-ring-ink-tertiary ${FIELD_FOCUS}`}`}>
        <textarea
          ref={inputRef}
          id={id}
          rows={rows}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`block w-full resize-y bg-transparent ${tallOnWide ? 'lg:min-h-[192px]' : ''} font-sans text-base leading-6 text-ink outline-none placeholder:text-ink-tertiary`}
        />
      </div>
      {error && <ErrorLine id={`${id}-error`}>{error}</ErrorLine>}
    </div>
  )
}

function ProviderLines({ provider }: { provider: Provider }) {
  return (
    <>
      <span className="block">{provider.legalName} · RUC {provider.ruc || RUC_PENDING.toLowerCase()}</span>
      <span className="block">{provider.address}</span>
      <span className="block">{PROVIDER_EMAIL}</span>
    </>
  )
}

export default function LibroPage() {
  useDocumentMeta({
    title: 'Libro de Reclamaciones - Oqupa',
    description: 'Presenta un reclamo o una queja a Oqupa. No necesitas una cuenta.',
  })
  const switchState = useCapabilitySwitchState(LIBRO_SWITCH)
  const [provider, setProvider] = useState<Provider>(() => providerFrom(null))
  const [form, setForm] = useState<LibroForm>(EMPTY_FORM)
  const [errors, setErrors] = useState<FormErrors>({})
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [filed, setFiled] = useState<{ receipt: Receipt; hoja: Hoja } | null>(null)
  // One id per sheet: the same sheet sent again (a retry) gets its number back.
  const requestId = useRef<string>(newRequestId())
  const fieldRefs = useRef<Partial<Record<FormField, HTMLElement | null>>>({})
  const reg = (f: FormField) => (el: HTMLElement | null) => { fieldRefs.current[f] = el }

  useEffect(() => { void readProvider().then(setProvider) }, [])

  const set = <K extends keyof LibroForm>(k: K, v: LibroForm[K]) => {
    const next = { ...form, [k]: v }
    setForm(next)
    // After a first try, errors follow the text as it is fixed.
    if (tried) setErrors(validateForm(next))
  }

  const focusFirst = (errs: FormErrors) => {
    const first = FIELD_ORDER.find((f) => errs[f])
    const el = first ? fieldRefs.current[first] : null
    if (!el) return
    // Centre it first: the fixed header would cover a field focused at the top.
    el.scrollIntoView?.({ block: 'center' })
    el.focus({ preventScroll: true })
  }

  const submit = async () => {
    setTried(true)
    setFormError(null)
    const errs = validateForm(form)
    setErrors(errs)
    if (Object.keys(errs).length) {
      focusFirst(errs)
      return
    }
    setSending(true)
    const hoja = toHoja(form)
    const res = await fileReclamo(hoja, requestId.current)
    setSending(false)
    if (res.status === 'filed') {
      setFiled({ receipt: res, hoja })
      window.scrollTo(0, 0)
      return
    }
    const field = formFieldFor(res.field)
    if (field) {
      const serverErrs = { [field]: res.message } as FormErrors
      // The address error belongs on the address once it is open.
      if (field === 'email' && form.showAddress && !form.email.trim()) serverErrs.address = res.message
      setErrors(serverErrs)
      focusFirst(serverErrs)
    } else {
      setFormError(res.message)
    }
  }

  if (filed) return <LibroDone filed={filed} provider={provider} />

  const today = limaToday()
  const off = switchState === false

  return (
    <div className="mx-auto w-full max-w-[1080px] px-4 pt-28 pb-16 sm:px-6 sm:pt-32">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <BookOpen aria-hidden="true" className="h-7 w-7 shrink-0 text-secondary" strokeWidth={1.8} />
            <h1 className="font-serif text-[28px] font-normal leading-tight text-ink sm:text-[32px]">Libro de Reclamaciones</h1>
          </div>
          <p className="mt-1.5 text-[15px] text-ink-secondary">Hoja de Reclamación · {longDate(today)}</p>
        </div>
        <address className="rounded-chip bg-surface-muted px-4 py-3 text-[14px] not-italic leading-5 text-ink-secondary lg:bg-transparent lg:p-0 lg:text-right">
          <ProviderLines provider={provider} />
        </address>
      </header>

      {off ? (
        <p className="mt-10 max-w-xl text-base text-ink">{NOT_AVAILABLE}</p>
      ) : (
        <form
          noValidate
          onSubmit={(e) => { e.preventDefault(); void submit() }}
          className="mt-8"
        >
          <div className="grid grid-cols-1 gap-x-10 gap-y-6 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-5">
              <div className="flex flex-col gap-1.5" ref={reg('type') as (el: HTMLDivElement | null) => void} tabIndex={-1}>
                <span className={LABEL}>Tipo</span>
                <ChoiceGroup<ClaimType>
                  label="Tipo"
                  wide
                  value={form.type}
                  onChange={(v) => set('type', v)}
                  options={[
                    { value: 'reclamo', title: 'Reclamo', description: DEFINITIONS.reclamo },
                    { value: 'queja', title: 'Queja', description: DEFINITIONS.queja },
                  ]}
                />
              </div>

              <TextField
                ref={reg('name') as (el: HTMLInputElement | null) => void}
                label="Nombre completo"
                autoComplete="name"
                value={form.name}
                maxLength={200}
                onChange={(e) => set('name', e.target.value)}
                error={errors.name}
              />

              <div className="flex gap-3">
                <DocumentSelect
                  value={form.documentType}
                  onChange={(v) => set('documentType', v)}
                  selectRef={reg('documentType') as (el: HTMLSelectElement | null) => void}
                />
                <TextField
                  ref={reg('documentNumber') as (el: HTMLInputElement | null) => void}
                  label="Número"
                  fieldClassName="min-w-0 flex-1"
                  inputMode={form.documentType === 'DNI' ? 'numeric' : 'text'}
                  maxLength={20}
                  value={form.documentNumber}
                  onChange={(e) => set('documentNumber', e.target.value)}
                  error={errors.documentNumber}
                />
              </div>

              <div className="flex flex-col gap-2">
                <TextField
                  ref={reg('email') as (el: HTMLInputElement | null) => void}
                  label="Correo electrónico"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  maxLength={254}
                  value={form.email}
                  onChange={(e) => set('email', e.target.value)}
                  error={errors.email}
                  hint={form.showAddress ? 'Opcional si nos das tu domicilio.' : 'Te enviamos aquí una copia y la respuesta.'}
                />
                {!form.showAddress && (
                  <button
                    type="button"
                    onClick={() => set('showAddress', true)}
                    className="inline-flex min-h-[44px] items-center self-start rounded-md font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover focus-visible:outline-2 focus-visible:outline-secondary"
                  >
                    Prefiero dar mi domicilio
                  </button>
                )}
              </div>

              {form.showAddress && (
                <TextField
                  ref={reg('address') as (el: HTMLInputElement | null) => void}
                  label="Domicilio"
                  autoComplete="street-address"
                  maxLength={300}
                  value={form.address}
                  onChange={(e) => set('address', e.target.value)}
                  error={errors.address}
                  hint="Calle y número, distrito, provincia."
                />
              )}

              <TextField
                ref={reg('phone') as (el: HTMLInputElement | null) => void}
                label="Celular (opcional)"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                maxLength={30}
                placeholder="999 999 999"
                value={form.phone}
                onChange={(e) => set('phone', e.target.value)}
                error={errors.phone}
              />

              <div className="-ml-1 flex flex-col gap-1 [&>p]:ml-1">
                <Checkbox label="Soy menor de edad" checked={form.isMinor} onChange={(v) => set('isMinor', v)} />
                {!form.isMinor && (
                  <p className="text-[14px] leading-5 text-ink-secondary">Si eres menor, te pediremos los datos de tu padre, madre o apoderado.</p>
                )}
              </div>

              {form.isMinor && (
                <fieldset className="flex flex-col gap-5 rounded-card bg-white p-4 inset-ring-1 inset-ring-border">
                  <legend className="sr-only">Tu padre, madre o apoderado</legend>
                  <p className="font-sans text-[15px] font-medium text-ink">Tu padre, madre o apoderado</p>
                  <TextField
                    ref={reg('guardianName') as (el: HTMLInputElement | null) => void}
                    label="Nombre completo (opcional)"
                    maxLength={200}
                    value={form.guardianName}
                    onChange={(e) => set('guardianName', e.target.value)}
                    error={errors.guardianName}
                  />
                  <TextField
                    label="Celular (opcional)"
                    type="tel"
                    inputMode="tel"
                    maxLength={30}
                    value={form.guardianPhone}
                    onChange={(e) => set('guardianPhone', e.target.value)}
                  />
                  <TextField
                    ref={reg('guardianEmail') as (el: HTMLInputElement | null) => void}
                    label="Correo electrónico (opcional)"
                    type="email"
                    inputMode="email"
                    maxLength={254}
                    value={form.guardianEmail}
                    onChange={(e) => set('guardianEmail', e.target.value)}
                    error={errors.guardianEmail}
                  />
                </fieldset>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-5">
              <div className="flex flex-col gap-2" ref={reg('topic') as (el: HTMLDivElement | null) => void} tabIndex={-1}>
                <span className={LABEL} id="libro-topic">¿Sobre qué?{OPTIONAL}</span>
                <div role="group" aria-labelledby="libro-topic" className="flex flex-wrap gap-2">
                  {TOPICS.map((t) => (
                    <FilterChip key={t} selected={form.topic === t} onToggle={() => set('topic', form.topic === t ? null : t)}>
                      {t}
                    </FilterChip>
                  ))}
                </div>
                {errors.topic && <ErrorLine id="libro-topic-error">{errors.topic}</ErrorLine>}
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-start gap-3">
                  <TextField
                    ref={reg('amount') as (el: HTMLInputElement | null) => void}
                    label="Monto (opcional)"
                    fieldClassName="min-w-0 flex-1"
                    inputMode="decimal"
                    maxLength={14}
                    prefix={form.currency === 'USD' ? 'US$' : 'S/'}
                    value={form.amount}
                    onChange={(e) => set('amount', e.target.value)}
                    error={errors.amount}
                  />
                  <SegmentedControl<Currency>
                    label="Moneda"
                    className="mt-[28px] w-[124px] shrink-0"
                    value={form.currency}
                    onChange={(v) => set('currency', v)}
                    options={[{ value: 'PEN', label: 'S/' }, { value: 'USD', label: 'US$' }]}
                  />
                </div>
              </div>

              <TextArea
                label="Detalle"
                rows={5}
                tallOnWide
                maxLength={5000}
                placeholder="Cuéntanos qué pasó."
                value={form.detail}
                onChange={(v) => set('detail', v)}
                error={errors.detail}
                inputRef={reg('detail') as (el: HTMLTextAreaElement | null) => void}
              />
              <TextArea
                label="Tu pedido"
                optional
                rows={3}
                maxLength={2000}
                placeholder="¿Qué te gustaría que hagamos?"
                value={form.request}
                onChange={(v) => set('request', v)}
                error={errors.request}
                inputRef={reg('request') as (el: HTMLTextAreaElement | null) => void}
              />
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-5 border-t border-border pt-6 lg:flex-row lg:items-start lg:justify-between lg:gap-10">
            <div className="flex max-w-[640px] flex-col gap-2 text-[14px] leading-5 text-ink-secondary">
              <p className="font-medium text-ink">Te respondemos por escrito a tu correo, o por carta si nos das solo tu domicilio.</p>
              {NOTICES.map((n) => <p key={n}>{n}</p>)}
            </div>
            <div className="flex flex-col gap-2 lg:w-[260px] lg:shrink-0">
              {formError && <ErrorLine id="libro-form-error">{formError}</ErrorLine>}
              <Button type="submit" variant="main" isLoading={sending} className="h-[52px] w-full px-6 text-base">
                Enviar {form.type === 'queja' ? 'queja' : 'reclamo'}
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  )
}

function DocumentSelect({
  value, onChange, selectRef,
}: { value: DocumentType; onChange: (v: DocumentType) => void; selectRef: (el: HTMLSelectElement | null) => void }) {
  const id = useId()
  return (
    <div className="flex w-[148px] shrink-0 flex-col gap-1.5 sm:w-[190px]">
      <label htmlFor={id} className={LABEL}>Documento</label>
      <div className={`relative flex h-[52px] items-center rounded-chip bg-white inset-ring-1 inset-ring-separator hover:inset-ring-ink-tertiary ${FIELD_FOCUS}`}>
        <select
          ref={selectRef}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value as DocumentType)}
          className="h-full w-full cursor-pointer appearance-none truncate bg-transparent pl-3.5 pr-9 font-sans text-base text-ink outline-none"
        >
          {(Object.keys(DOCUMENT_LABELS) as DocumentType[]).map((k) => (
            <option key={k} value={k}>{DOCUMENT_LABELS[k]}</option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 h-4 w-4 text-ink-secondary" />
      </div>
    </div>
  )
}

/** "Recibimos tu reclamo": the number, where the copy went, the answer date. */
export function LibroDone({ filed, provider }: { filed: { receipt: Receipt; hoja: Hoja }; provider: Provider }) {
  const { receipt, hoja } = filed
  const noun = hoja.type === 'queja' ? 'queja' : 'reclamo'
  const email = hoja.consumer.email
  return (
    <>
      <div className="hoja-screen mx-auto flex w-full max-w-[560px] flex-col items-center px-4 pt-32 pb-20 text-center sm:px-6 sm:pt-40">
        <span aria-hidden="true" className="flex size-[88px] items-center justify-center rounded-full bg-secondary">
          <Check className="h-11 w-11 text-white" strokeWidth={2.6} />
        </span>
        <h1 className="mt-5 font-serif text-[28px] font-normal leading-tight text-ink sm:text-[34px]">Recibimos tu {noun}</h1>
        <p className="mt-3 text-base leading-6 text-ink-secondary">
          Hoja N.º <span className="font-medium text-ink">{receipt.number}</span>.
          {email ? <> Te enviamos una copia a <span className="block text-ink [overflow-wrap:anywhere]">{email}</span></> : null}
          {email ? '' : ' '}Te respondemos por escrito hasta el <span className="whitespace-nowrap font-medium text-ink">{longDate(receipt.dueDate)}</span>.
        </p>
        <p className="mt-2 text-[14px] leading-5 text-ink-secondary">15 días hábiles, sin contar sábados, domingos ni feriados.</p>
        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Button type="button" variant="outline" className="h-[52px] w-full px-6 sm:w-auto" onClick={() => window.print()}>
            <Printer aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} /> Descargar o imprimir
          </Button>
          <Link
            to="/explorar"
            className="inline-flex h-[52px] w-full items-center justify-center rounded-full bg-secondary px-6 font-sans text-base font-bold uppercase tracking-[1px] text-white hover:bg-green-d focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary sm:w-auto"
          >
            Ir al mapa
          </Link>
        </div>
      </div>
      <HojaCopy hoja={hoja} receipt={receipt} provider={provider} />
    </>
  )
}

/** The Hoja as filed, for the printer only (Anexo I order; lib/libro-copy.js wording). */
export function HojaCopy({ hoja, receipt, provider }: { hoja: Hoja; receipt: Receipt; provider: Provider }) {
  const s = copySections(hoja, receipt, provider)
  const block = (title: string | null, rows: [string, string][]) => (
    <section className="mt-5 break-inside-avoid">
      {title && <h2 className="border-b-2 border-secondary pb-1 font-sans text-[13px] font-bold uppercase tracking-[0.6px] text-ink">{title}</h2>}
      <dl className="mt-2">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[140px_minmax(0,1fr)] gap-3 py-1 sm:grid-cols-[minmax(0,40%)_minmax(0,1fr)] text-[12px] leading-[17px]">
            <dt className="text-ink-secondary [overflow-wrap:anywhere]">{k}</dt>
            <dd className="whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
  return (
    <article className="hoja-print hidden bg-white p-8 text-ink print:block" aria-hidden="true">
      <p className="font-sans text-[11px] font-bold uppercase tracking-[1px] text-ink-secondary">{provider.legalName} · Libro de Reclamaciones</p>
      <h1 className="mt-1 font-serif text-[24px] font-normal">Hoja de Reclamación N.º {receipt.number}</h1>
      {block(null, s.header)}
      {block(SECTION_TITLES.provider, s.provider)}
      {block(SECTION_TITLES.consumer, s.consumer)}
      {block(SECTION_TITLES.item, s.item)}
      {block(SECTION_TITLES.claim, s.claim)}
      {block(SECTION_TITLES.answer, s.answer)}
      <div className="mt-6 space-y-1 text-[10px] leading-[14px] text-ink-secondary">
        <p><strong>Reclamo:</strong> {DEFINITIONS.reclamo}</p>
        <p><strong>Queja:</strong> {DEFINITIONS.queja}</p>
        {NOTICES.map((n) => <p key={n}>{n}</p>)}
      </div>
    </article>
  )
}

