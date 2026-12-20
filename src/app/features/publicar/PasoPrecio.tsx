// Paso 4 · Precio y ayuda (concept w-pub4, m-w-pub4): the price in S/ or
// US$ with commas as it is typed (ADR-061), "¿Quieres ayuda de asesores?"
// (ADR-071 #7, PUB-00; on at the start, as drawn), and the name it is
// published under — nobody chooses it (ADR-082).
import { AlertCircle, Building2, Handshake, User } from 'lucide-react'
import { Button, ChoiceGroup, SegmentedControl, Switch, TextField } from '@/app/components/ui'
import WizardAuthorisation from '@/app/features/listings/components/WizardAuthorisation'
import { AUTHORISATION_WORDS } from '@/app/features/listings/authorisation/listingAuthorisation'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useListingFormStore } from '@/stores/listingFormStore'
import { parseLocaleNumber } from '@/lib/localeNumber'
import { formatLocaleNumberText, formatSavedNumber, useGroupedNumberBox } from '@/lib/groupedNumber'
import type { Currency } from '@/types/enums'
import { usePhonePublicar } from './phonePublicar'
import { CURRENCY_WORD, priceLabel, type StepErrors } from './wizardModel'
import { publisherCard, type AsesorOption, type Attends, type HouseOwnership, type PublishAs } from './publishAs'

/**
 * PUB-21 (concept D6 w-pub4-agent, LST-04): a member publishing says whose
 * house it is; «De un cliente» needs the owner's written authorisation.
 */
export interface WhoseHouse {
  /** «Se publica como {inmobiliaria}, contigo a cargo, y se queda con {inmobiliaria} si te vas.» */
  line: string
  ownership: HouseOwnership
  onOwnership: (o: HouseOwnership) => void
  ticked: boolean
  onTick: (next: boolean) => void
  file: File | null
  onFile: (file: File | null) => void
  /** While publishing, nothing here changes. */
  locked: boolean
}

const OWNERSHIP_OPTIONS: Array<{ value: HouseOwnership; label: string }> = [
  { value: 'client', label: 'De un cliente' },
  { value: 'own', label: 'Mía' },
]

export interface WhoAttends {
  state: 'loading' | 'error' | 'ready'
  options: AsesorOption[]
  /** While publishing, the pick cannot change. */
  locked: boolean
  onPick: (a: Attends) => void
  onRetry: () => void
}

/** PUB-19 (ADR-086 #6): "Quién atiende", for an administradora who does not attend. */
function QuienAtiende({ who, attends }: { who: WhoAttends; attends: Attends | null }) {
  const NONE = '_none'
  const choices = [
    ...who.options.map((o) => ({ value: o.uid, title: o.name, ...(o.isDefault ? { description: 'Predeterminado' } : {}) })),
    { value: NONE, title: 'Sin asesor', description: 'Nadie atiende por ahora. Los compradores no podrán escribir hasta que pongas a alguien.' },
  ]
  const value = attends?.kind === 'asesor' ? attends.uid : attends?.kind === 'none' ? NONE : ''
  return (
    <section className="mt-3 rounded-card bg-white p-4 shadow-card sm:p-5">
      <h2 id="quien-atiende" className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Quién atiende</h2>
      {who.state === 'loading' && <p className="mt-2 text-[15px] leading-5 text-ink-secondary">Cargando tu equipo…</p>}
      {who.state === 'error' && (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <p role="alert" className="flex items-center gap-1.5 text-[15px] leading-5 text-error-strong">
            <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0 text-error" />
            <span>No pudimos cargar tu equipo.</span>
          </p>
          <Button variant="outline" size="sm" onClick={who.onRetry}>Reintentar</Button>
        </div>
      )}
      {who.state === 'ready' && (
        <div aria-disabled={who.locked || undefined} className={`mt-3 ${who.locked ? 'pointer-events-none opacity-60' : ''}`}>
          <ChoiceGroup
            label="Quién atiende"
            wide
            options={choices}
            value={value}
            onChange={(v) => {
              if (who.locked) return
              const o = who.options.find((x) => x.uid === v)
              who.onPick(o ? { kind: 'asesor', uid: o.uid, name: o.name } : { kind: 'none' })
            }}
          />
        </div>
      )}
    </section>
  )
}

function CurrencyChoice({ value, onChange, narrow = false }: { value: Currency; onChange: (c: Currency) => void; narrow?: boolean }) {
  const options: Currency[] = ['USD', 'PEN']
  return (
    <div role="radiogroup" aria-label="Moneda" className={`flex h-[52px] w-[136px] shrink-0 rounded-full bg-surface-muted p-1 ${narrow ? '' : 'sm:w-[180px]'}`}>
      {options.map((c) => {
        const on = value === c
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(c)}
            className={`flex-1 cursor-pointer rounded-full font-sans text-base font-medium transition-colors duration-150 ${
              on ? 'bg-white text-ink shadow-[0_1px_3px_color-mix(in_srgb,var(--color-ink)_12%,transparent)]' : 'text-ink-secondary hover:text-ink'
            } ${FOCUS_RING}`}
          >
            {CURRENCY_WORD[c]}
          </button>
        )
      })}
    </div>
  )
}

export default function PasoPrecio({ errors, showErrors, publishAs, personName, preview, section = false, attends = null, whoAttends, whoseHouse }: {
  errors: StepErrors
  showErrors: boolean
  publishAs: PublishAs | null
  personName: string
  /** PUB-19: who she put in charge (an administradora who does not attend). */
  attends?: Attends | null
  whoAttends?: WhoAttends
  /** PUB-21: «¿De quién es la casa?» and the authorisation (switch `listingAuthorisation`). */
  whoseHouse?: WhoseHouse
  /**
   * `section` (PUB-04b): inside Editar's "Precio" card — the price only. Agent
   * help is its own card there, and who it is published as never changes.
   */
  section?: boolean
  /** The phone's "Así la verán" (on the computer it is the column at the right). */
  preview?: React.ReactNode
}) {
  const data = useListingFormStore((s) => s.data)
  const updateData = useListingFormStore((s) => s.updateData)
  const price = useGroupedNumberBox(formatSavedNumber(data.amount), (text) => {
    const n = parseLocaleNumber(text)
    updateData({ amount: typeof n === 'number' && Number.isFinite(n) ? n : null })
  })
  const amountError = showErrors ? errors.amount : undefined
  const company = publishAs?.kind === 'company'
  const card = publishAs ? publisherCard(publishAs, personName, attends) : null
  // VAR-06: the phone draws the price alone, and the help card with its icon (m-w-pub4).
  const phone = usePhonePublicar()

  return (
    <div>
      {!section && (
        <h1 className="font-serif text-[28px] font-normal leading-[34px] text-ink lg:text-[34px] lg:leading-10">
          {whoseHouse ? 'Precio y autorización' : whoAttends ? 'Precio y quién atiende' : 'Precio y ayuda'}
        </h1>
      )}

      <div className={`${section ? '' : 'mt-5'} flex flex-col gap-2.5`}>
        {!phone && <span id="precio-label" className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">{priceLabel(data)}</span>}
        <div className="flex items-start gap-2.5">
          <CurrencyChoice narrow={section} value={data.currency} onChange={(c) => updateData({ currency: c })} />
          <div className={`min-w-0 flex-1 ${section ? '' : 'sm:max-w-[300px]'} [&_label]:sr-only [&_input]:text-[20px] [&_input]:font-medium`}>
            <TextField
              label={`${priceLabel(data)} en ${CURRENCY_WORD[data.currency]}`}
              inputMode="decimal"
              placeholder={data.operationType === 'venta' ? '185,000' : '1,400'}
              error={amountError}
              {...price.inputProps}
              onBlur={() => {
                const t = formatLocaleNumberText(price.text)
                if (t !== null && t !== price.text) price.setText(t)
              }}
            />
          </div>
        </div>
        {!amountError && !phone && <p className="text-[15px] leading-5 text-ink-secondary">Escribe solo números; ponemos las comas.</p>}
      </div>

      {/* Company listings never ask for help (11 §4). */}
      {!company && !section && (
        <div className="mt-6 flex items-center gap-3 rounded-card bg-white p-4 shadow-card sm:p-5">
          <span aria-hidden="true" data-testid="help-icon" className={`${phone ? 'flex' : 'hidden min-[400px]:flex'} size-11 shrink-0 items-center justify-center rounded-[12px] bg-green-soft text-green-d`}>
            <Handshake className="h-[22px] w-[22px]" strokeWidth={1.9} />
          </span>
          <div className="min-w-0 flex-1 cursor-pointer" onClick={() => updateData({ wantsRealtorHelp: !data.wantsRealtorHelp })}>
            <p className="font-sans text-base font-medium text-ink">¿Quieres ayuda de asesores?</p>
            <p className="text-[15px] leading-5 text-ink-secondary">Asesores de tu zona pueden ofrecerte ayuda. Tú decides.</p>
          </div>
          <Switch hideLabel label="¿Quieres ayuda de asesores?" checked={data.wantsRealtorHelp} onChange={(next) => updateData({ wantsRealtorHelp: next })} />
        </div>
      )}

      {whoseHouse && !section && (
        <>
          <div className="mt-5 flex flex-col gap-2.5">
            <span aria-hidden="true" className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">¿De quién es la casa?</span>
            <div aria-disabled={whoseHouse.locked || undefined} className={whoseHouse.locked ? 'pointer-events-none opacity-60' : ''}>
              <SegmentedControl
                label="¿De quién es la casa?"
                options={OWNERSHIP_OPTIONS}
                value={whoseHouse.ownership}
                onChange={(o) => { if (!whoseHouse.locked) whoseHouse.onOwnership(o) }}
                className="h-[52px] w-full max-w-[490px]"
              />
            </div>
          </div>
          <p className="mt-2.5 flex items-start gap-2 text-[15px] leading-5 text-ink">
            <Building2 aria-hidden="true" className="mt-0.5 h-[17px] w-[17px] flex-none text-secondary" strokeWidth={1.9} />
            <span>{whoseHouse.line}</span>
          </p>
          {whoseHouse.ownership === 'client' && (
            <div className="mt-3.5 max-w-[600px]">
              <WizardAuthorisation
                ticked={whoseHouse.ticked}
                onTick={whoseHouse.onTick}
                file={whoseHouse.file}
                onFile={whoseHouse.onFile}
                locked={whoseHouse.locked}
              />
              {!whoseHouse.ticked && (
                // The computer says it at the foot, beside PUBLICAR (D6).
                <p id="authorisation-hint-phone" className="mt-3 font-sans text-[15px] leading-5 text-ink lg:hidden">{AUTHORISATION_WORDS.hint}</p>
              )}
            </div>
          )}
        </>
      )}

      {card && !section && !whoseHouse && (
        <div className={`mt-3 items-center gap-3 rounded-card p-4 sm:p-5 ${whoAttends ? 'bg-surface-muted' : 'bg-white shadow-card'} ${company ? 'flex' : 'hidden lg:flex'}`}>
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-green-soft text-green-d">
            {company ? <Building2 className="h-[22px] w-[22px]" strokeWidth={1.9} /> : <User className="h-[22px] w-[22px]" strokeWidth={1.9} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-sans text-base font-medium text-ink">{card.title}</p>
            <p className="text-[15px] leading-5 text-ink-secondary">{card.body}</p>
          </div>
        </div>
      )}

      {whoAttends && !section && <QuienAtiende who={whoAttends} attends={attends} />}

      {preview && <div className="mt-6 lg:hidden">{preview}</div>}
      {phone && preview && !company && !section && (
        <p data-testid="direct-caption" className="mt-3 text-[15px] leading-5 text-ink-secondary">Dirá Dueño directo porque nadie más ofrece esta casa.</p>
      )}

      {showErrors && errors._publish && (
        <p role="alert" className="mt-4 flex items-start gap-1.5 font-sans text-[15px] leading-5 text-error-strong">
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-error" />
          <span>{errors._publish}</span>
        </p>
      )}
    </div>
  )
}
