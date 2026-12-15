import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, Download } from 'lucide-react'
import { Avatar, Button, ConfirmDialog, DataRow, DataTable, EmptyState, SegmentedControl, TableLoadingRows, TextField } from '@/app/components/ui'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { personFor } from '@/app/features/access/people'
import { downloadPdf, libroApi, LibroError, type HojaList, type HojaRow, type HojaView } from '../libroApi'
import { answeredShort, limaDay, longDay, shortDay, typeOf } from '../libroFormat'
import { DuePill, PlazoBar, useLibroTitle } from '../components/LibroBits'

/**
 * PUB-05 — the Libro de Reclamaciones' bandeja (concept w-ops-libro). Every
 * Hoja the website or the app filed, soonest due first, each with the 15
 * business days the law gives for a written answer (DS 011-2011-PCM art. 6;
 * the bar turns red with 3 left). Respondidas and Todas keep the book: Hojas
 * are kept 2 years (art. 12). Exportar para Indecopi makes one PDF of a
 * period's Hojas and answers (art. 11). Only the Reclamos area; the server
 * checks and logs every look.
 */
export default function LibroBandejaPage() {
  return (
    <ToastProvider>
      <Bandeja />
    </ToastProvider>
  )
}

const EMPTY: Record<HojaView, { title: string; line: string }> = {
  open: { title: 'No hay hojas abiertas', line: 'Cuando alguien presente un reclamo o una queja, aparece aquí con su plazo.' },
  answered: { title: 'Aún no hay hojas respondidas', line: 'Cada hoja respondida queda aquí 2 años.' },
  all: { title: 'El libro está vacío', line: 'Aún nadie presentó un reclamo ni una queja.' },
}

function Bandeja() {
  useSetPageMeta({ title: useLibroTitle(), accessArea: 'reclamos' })
  const navigate = useNavigate()
  const toast = useToast()
  const [view, setView] = useState<HojaView>('open')
  const [data, setData] = useState<HojaList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [exportOpen, setExportOpen] = useState(false)
  const [taking, setTaking] = useState<string | null>(null)

  const load = useCallback(async (v: HojaView) => {
    setLoading(true)
    setError(null)
    try {
      setData(await libroApi.list(v))
    } catch (err) {
      setData(null)
      setError(err instanceof LibroError ? err.message : 'No pudimos abrir el libro. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load(view) }, [load, view])

  const take = async (row: HojaRow) => {
    if (!row.case) return
    setTaking(row.number)
    try {
      const out = await libroApi.take(row.case.caseId, {})
      if (out.status === 'held') toast.show({ kind: 'error', message: `La tiene ${nameOf(out.holder)}.` })
      else if (out.status === 'taken') toast.show({ kind: 'done', message: `Tomaste la hoja ${row.number}.` })
      await load(view)
    } catch (err) {
      toast.show({ kind: 'error', message: err instanceof LibroError ? err.message : 'No pudimos tomar la hoja.' })
    } finally {
      setTaking(null)
    }
  }

  const counts = data?.counts
  const options: { value: HojaView; label: string }[] = [
    { value: 'open', label: counts ? `Abiertas · ${counts.open}` : 'Abiertas' },
    { value: 'answered', label: counts ? `Respondidas · ${counts.answered}` : 'Respondidas' },
    { value: 'all', label: 'Todas' },
  ]
  const rows = data?.rows ?? []
  const answered = view === 'answered'

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[560px] text-[15px] leading-[22px] text-ink-secondary">
          Respuesta por escrito en 15 días hábiles. Cada hoja se guarda 2 años.
        </p>
        <Button variant="outline" size="sm" className="self-start sm:self-auto" onClick={() => setExportOpen(true)}>
          <Download aria-hidden="true" className="h-[17px] w-[17px]" strokeWidth={2} />
          Exportar para Indecopi
        </Button>
      </div>

      <SegmentedControl
        label="Qué hojas ver"
        options={options}
        value={view}
        onChange={setView}
        className="mt-5 w-full max-w-[440px]"
      />

      <div className="mt-4">
        {error ? (
          <div className="rounded-card bg-white px-6 py-12 shadow-card inset-ring-1 inset-ring-border/70">
            <EmptyState icon={<BookOpen className="h-[26px] w-[26px]" strokeWidth={2} />} tone="muted" title={error} />
          </div>
        ) : !loading && rows.length === 0 ? (
          <div className="rounded-card bg-white px-6 py-12 shadow-card inset-ring-1 inset-ring-border/70">
            <EmptyState icon={<BookOpen className="h-[26px] w-[26px]" strokeWidth={2} />} title={EMPTY[view].title} line={EMPTY[view].line} />
          </div>
        ) : (
          <DataTable
            label="Hojas de reclamación"
            className="[&_table]:min-w-[760px]"
            columns={['Hoja', answered ? 'Respuesta' : 'Plazo', answered ? 'Venció' : 'Vence', 'Quién', 'Tipo', 'Sobre', '']}
          >
            {loading ? <TableLoadingRows columns={7} rows={3} /> : rows.map((r) => (
              <HojaTableRow
                key={r.number}
                row={r}
                opsOn={data?.opsOn === true}
                taking={taking === r.number}
                onOpen={() => navigate(`/app/reclamos/${r.number}`)}
                onTake={() => void take(r)}
              />
            ))}
          </DataTable>
        )}
        {data?.truncated && (
          <p className="mt-3 text-sm text-ink-secondary">Se muestran las 500 hojas más recientes. Exportar para Indecopi incluye todas las de un periodo.</p>
        )}
      </div>

      <p className="mt-4 text-[14.5px] leading-5 text-ink-secondary">
        Si alguien marcó «queja» pero reclama por un producto o un servicio, se responde como reclamo.
      </p>

      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} />
    </div>
  )
}

function nameOf(email: string | null | undefined): string {
  if (!email) return 'otra persona'
  return personFor(email)?.name ?? email
}

function HojaTableRow({ row: r, opsOn, taking, onOpen, onTake }: {
  row: HojaRow; opsOn: boolean; taking: boolean; onOpen: () => void; onTake: () => void
}) {
  const t = typeOf(r)
  const holder = r.case?.holder ?? null
  return (
    <DataRow label={`Hoja ${r.number}, ${r.name}`} onOpen={onOpen}>
      <td className="whitespace-nowrap font-medium tabular-nums">
        {r.number}
        {r.burst && <span className="block text-xs font-normal text-ink-secondary">Muchas desde una conexión</span>}
      </td>
      <td className="min-w-[164px]">
        {r.status === 'answered'
          ? <span className="whitespace-nowrap"><DuePill tone={r.onTime ? 'done' : 'late'}>{answeredShort(r.answerDate, r.onTime)}</DuePill></span>
          : typeof r.daysLeft === 'number' ? <PlazoBar daysLeft={r.daysLeft} /> : null}
      </td>
      <td className="whitespace-nowrap">{shortDay(r.dueDate)}</td>
      <td className="max-w-[180px] truncate">{r.name}</td>
      <td className="whitespace-nowrap">
        <span>{t.label}</span>
        {t.note && <span className="block text-xs text-ink-secondary">{t.note}</span>}
      </td>
      <td className="max-w-[180px] truncate text-ink-secondary">{r.about ?? '—'}</td>
      <td className="whitespace-nowrap text-right">
        {r.status === 'answered' ? null : holder ? (
          <span className="inline-flex" title={holder.mine ? 'La tienes tú' : `La tiene ${nameOf(holder.email)}`}>
            <Avatar name={nameOf(holder.email)} size={28} />
            <span className="sr-only">{holder.mine ? 'La tienes tú' : `La tiene ${nameOf(holder.email)}`}</span>
          </span>
        ) : opsOn && r.case ? (
          <Button variant="outline" size="sm" className="h-[30px]! px-3! text-xs!" isLoading={taking} onClick={onTake}>Tomar</Button>
        ) : (
          <span className="text-ink-tertiary" aria-label="Sin asignar">—</span>
        )}
      </td>
    </DataRow>
  )
}

function ExportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const today = limaDay(Date.now())
  const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`)
  const [to, setTo] = useState(today)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async () => {
    setSaving(true)
    setError(null)
    try {
      const out = await libroApi.exportPeriod(from, to)
      if (out.status === 'ok') {
        downloadPdf(out.filename, out.pdfBase64)
        onClose()
      } else if (out.status === 'empty') {
        setError('No hay hojas en ese periodo.')
      } else {
        setError(out.refusal.message)
      }
    } catch (err) {
      setError(err instanceof LibroError ? err.message : 'No pudimos preparar el PDF. Intenta de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ConfirmDialog
      open={open}
      title="Exportar para Indecopi"
      body="Un PDF con cada hoja presentada en el periodo, con su respuesta, en el formato de la hoja de reclamación."
      tone="main"
      confirmLabel="Descargar PDF"
      saving={saving}
      error={error}
      onConfirm={() => void run()}
      onCancel={() => { setError(null); onClose() }}
      extra={(
        <div className="mt-1 grid grid-cols-2 gap-3">
          <TextField label="Desde" type="date" lang="es-PE" hint={from ? longDay(from) : undefined} value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          <TextField label="Hasta" type="date" lang="es-PE" hint={to ? longDay(to) : undefined} value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} />
        </div>
      )}
    />
  )
}
