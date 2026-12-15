import { useEffect, useState } from 'react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import Switch from '@/app/components/ui/Switch'
import {
  getCookiePurposes,
  setCookiePurposes,
  type CookiePurposes,
} from '@/lib/analyticsSuppression'

/**
 * DISC-13 — "Elegir cookies" (concept W-I3 / W-L4). One switch per purpose:
 * Medición (Google Analytics) and Anuncios (Meta). The necessary cookies are
 * always on and have no switch. Both purposes start off until the visitor
 * chooses; after that they show the saved choice.
 *
 * A centred window on a computer, a bottom sheet on a phone (Modal `sheet`).
 * RECHAZAR TODAS and ACEPTAR TODAS look the same — equal prominence, as on
 * the banner (RD 100-2024) — and save at once; GUARDAR saves the switches.
 */
const ROWS: Array<{ key: keyof CookiePurposes | 'necessary'; title: string; text: string }> = [
  { key: 'necessary', title: 'Necesarias', text: 'Para que el sitio funcione y recuerde tu sesión.' },
  { key: 'measurement', title: 'Medición', text: 'Google Analytics: cómo se usa Oqupa.' },
  { key: 'ads', title: 'Anuncios', text: 'Meta: medir nuestros anuncios.' },
]

export default function CookieChoices({
  isOpen,
  onClose,
  onSaved,
}: {
  isOpen: boolean
  onClose: () => void
  /** Called after any of the three buttons saved a choice. */
  onSaved: () => void
}) {
  const [draft, setDraft] = useState<CookiePurposes>({ measurement: false, ads: false })

  // Each time it opens, start from what is saved (or everything off).
  useEffect(() => {
    if (isOpen) setDraft(getCookiePurposes() ?? { measurement: false, ads: false })
  }, [isOpen])

  const save = (next: CookiePurposes) => {
    setCookiePurposes(next)
    onSaved()
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Cookies"
      placement="sheet"
      dataAttributes={{ 'data-cookie-choices': '' }}
    >
      <p className="text-sm leading-relaxed text-text-secondary">
        Tú eliges qué usamos. Puedes cambiarlo cuando quieras.
      </p>
      <ul className="mt-2">
        {ROWS.map((row, i) => (
          <li
            key={row.key}
            className={`flex min-h-16 items-center gap-4 py-2 ${i ? 'border-t border-border' : ''}`}
          >
            <div className="min-w-0 flex-1">
              <p className="font-sans text-base font-medium text-text-primary">{row.title}</p>
              <p className="text-sm leading-snug text-text-secondary">{row.text}</p>
            </div>
            {row.key === 'necessary' ? (
              <span className="shrink-0 whitespace-nowrap text-sm font-medium text-text-primary">
                Siempre activas
              </span>
            ) : (
              <Switch
                hideLabel
                label={row.title}
                checked={draft[row.key]}
                onChange={(on) => {
                  const key = row.key as keyof CookiePurposes
                  setDraft((d) => ({ ...d, [key]: on }))
                }}
              />
            )}
          </li>
        ))}
      </ul>
      {/* Full width and stacked at every size: the two "todas" buttons stay the
          same width (equal prominence) even where their labels would not fit
          side by side. */}
      <div className="mt-4 flex flex-col gap-3">
        <Button type="button" variant="outline" onClick={() => save({ measurement: false, ads: false })} className="w-full">
          RECHAZAR TODAS
        </Button>
        <Button type="button" variant="outline" onClick={() => save({ measurement: true, ads: true })} className="w-full">
          ACEPTAR TODAS
        </Button>
        <Button type="button" variant="main" onClick={() => save(draft)} className="w-full">
          GUARDAR
        </Button>
      </div>
    </Modal>
  )
}
