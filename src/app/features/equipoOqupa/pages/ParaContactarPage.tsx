import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Avatar, Button } from '@/app/components/ui'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import { OpsError } from '../opsApi'
import { stateOfError, type AreaState } from '../useOpsQueues'
import { salesApi, type SalesList, type SalesRow, type SalesTab } from '../sales/salesApi'
import {
  emailButton, emptyLine, FOOT_NOTE, reasonWord, tabLabel, TAB_ORDER, agoWord, whatsappHref, whoLine,
} from '../sales/salesWords'
import { NoAccess, Panel, ServerError, SignInAgain, ToolsOff } from '../components/QueueStates'
import { AuditNote, TeamHomeTabs } from '../components/TeamHomeBits'

/**
 * NEG-36 — «Para contactar» (concept F11, w-contactar). The Ventas area's list of inmobiliarias that created a page and
 * never paid (Nuevas), the ones that stopped paying (Dejaron de pagar: WhatsApp only), and the ones already written to
 * (Ya contactadas). Each row has WHATSAPP and, for Nuevas, ENVIAR CORREO — the one Negocio offer email (F10), at most
 * one per agency; the server refuses a second. The Ventas area only: teamSales checks it again and logs every look
 * and every send.
 */
export default function ParaContactarPage() {
  return (
    <ToastProvider>
      <Inner />
    </ToastProvider>
  )
}

function Inner() {
  useSetPageMeta({ title: 'Para contactar', subtitle: 'Solo personas a quienes venderles Negocio. Todo lo demás se resuelve solo.' })
  const toast = useToast()
  const [state, setState] = useState<{ status: 'ok'; data: SalesList } | Exclude<AreaState, { status: 'ok' }>>({ status: 'loading' })
  const [tab, setTab] = useState<SalesTab>('new')
  const [busy, setBusy] = useState<string | null>(null)
  const seq = useRef(0)

  const load = useCallback(async () => {
    const run = (seq.current += 1)
    setState((s) => (s.status === 'ok' ? s : { status: 'loading' }))
    let next: typeof state
    try {
      next = { status: 'ok', data: await salesApi.list() }
    } catch (err) {
      next = stateOfError(err) as typeof state
    }
    if (run === seq.current) setState(next)
  }, [])

  useEffect(() => { void load() }, [load])

  const sendEmail = async (row: SalesRow) => {
    if (busy) return
    setBusy(row.inmId)
    try {
      const out = await salesApi.offer(row.inmId)
      toast.show({ kind: 'done', message: out.status === 'resent' ? `Reenviamos el correo a ${row.name}.` : `Enviamos el correo a ${row.name}.` })
    } catch (err) {
      toast.show({ kind: 'error', message: err instanceof OpsError ? err.message : 'No pudimos enviar el correo.' })
    } finally {
      setBusy(null)
      void load()
    }
  }

  // The WhatsApp link opens by itself; this only tells the server the team wrote, which moves the row to Ya contactadas.
  const wroteWhatsapp = async (row: SalesRow) => {
    try {
      await salesApi.whatsapp(row.inmId)
    } catch {
      /* the link already opened; the note can wait for the next press */
    }
    void load()
  }

  if (state.status === 'denied') return <Page><Panel><NoAccess /></Panel></Page>
  if (state.status === 'off') return <Page><Panel><ToolsOff /></Panel></Page>
  if (state.status === 'signin') return <Page><Panel><SignInAgain /></Panel></Page>
  if (state.status === 'error') return <Page><Panel><ServerError onRetry={() => void load()} /></Panel></Page>

  const data = state.status === 'ok' ? state.data : null
  const rows = (data?.rows ?? []).filter((r) => r.tab === tab)

  return (
    <Page>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div role="tablist" aria-label="Para contactar" className="flex min-w-0 gap-5 overflow-x-auto border-b border-border [scrollbar-width:none]">
          {TAB_ORDER.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`-mb-px h-11 shrink-0 cursor-pointer whitespace-nowrap border-b-2 font-sans text-[14px] font-medium [font-variant-numeric:lining-nums_tabular-nums] ${
                tab === t ? 'border-secondary text-secondary' : 'border-transparent text-ink-secondary hover:text-ink'
              }`}
            >
              {tabLabel(t, data?.counts)}
            </button>
          ))}
        </div>
        <span className="hidden h-8 shrink-0 items-center rounded-full bg-white px-3.5 font-sans text-[13px] font-medium uppercase tracking-[0.6px] text-ink inset-ring-1 inset-ring-border sm:inline-flex">
          Ventas
        </span>
      </div>

      <Panel className="p-0! sm:p-0!">
        {!data ? (
          <ul aria-hidden="true" className="divide-y divide-border px-5">
            {[0, 1, 2].map((i) => (
              <li key={i} className="flex items-center gap-3 py-4">
                <span className="h-9 w-9 rounded-[10px] bg-surface-strong" />
                <span className="h-4 flex-1 rounded bg-surface-muted" />
              </li>
            ))}
          </ul>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <span className="mb-1 inline-flex h-12 w-12 items-center justify-center rounded-full bg-green-soft text-green-d">
              <CheckCircle2 aria-hidden="true" className="h-6 w-6" strokeWidth={2} />
            </span>
            <h2 className="font-sans text-base font-medium text-ink">Nadie por contactar aquí</h2>
            <p className="max-w-[420px] text-[14.5px] leading-5 text-ink-secondary">{emptyLine[tab]}</p>
          </div>
        ) : (
          <>
            {/* Computer: one table, as the concept draws it. */}
            <table className="hidden w-full table-fixed text-left lg:table">
              <caption className="sr-only">Inmobiliarias para contactar</caption>
              <thead>
                <tr className="border-b border-border">
                  {['Quién', 'Por qué aparece', 'Desde', ''].map((h, i) => (
                    <th key={h || 'acciones'} scope="col" className={`px-3 py-3 font-sans text-[12px] font-medium uppercase tracking-[0.6px] text-ink-secondary first:pl-5 last:pr-5 ${COL[i]}`}>
                      {h || <span className="sr-only">Acciones</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.inmId} className="align-middle">
                    <td className="py-3 pr-3 pl-5"><Who row={r} /></td>
                    <td className="px-3 py-3 text-[14px] leading-5 text-ink">{reasonWord(r, data.nowMs)}</td>
                    <td className="px-3 py-3 text-[14px] leading-5 text-ink-secondary">{agoWord(r.sinceMs, data.nowMs)}</td>
                    <td className="py-3 pr-5 pl-3">
                      <Actions row={r} busy={busy === r.inmId} onEmail={() => void sendEmail(r)} onWhatsapp={() => void wroteWhatsapp(r)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* Phone and tablet: one card per agency. */}
            <ul className="divide-y divide-border lg:hidden">
              {rows.map((r) => (
                <li key={r.inmId} className="flex flex-col gap-3 px-4 py-4 sm:px-5">
                  <Who row={r} />
                  <p className="text-[14px] leading-5 text-ink">
                    <span className="sr-only">Por qué aparece: </span>{reasonWord(r, data.nowMs)}
                    {r.reason.code !== 'opened_checkout' && agoWord(r.sinceMs, data.nowMs) && <span className="text-ink-secondary"> · {agoWord(r.sinceMs, data.nowMs)}</span>}
                  </p>
                  <Actions row={r} stacked busy={busy === r.inmId} onEmail={() => void sendEmail(r)} onWhatsapp={() => void wroteWhatsapp(r)} />
                </li>
              ))}
            </ul>
          </>
        )}
        {data?.truncated && (
          <p className="border-t border-border px-5 py-3 text-sm text-ink-secondary">Hay más inmobiliarias de las que caben aquí: se muestran las más antiguas.</p>
        )}
      </Panel>

      {tab !== 'lapsed' && <p className="mt-3 text-[13px] leading-5 text-ink-secondary">{FOOT_NOTE}</p>}
      <AuditNote />
    </Page>
  )
}

const COL = ['w-[28%]', 'w-[30%]', 'w-[14%]', 'w-[28%]']

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <TeamHomeTabs />
      {children}
    </div>
  )
}

function Who({ row }: { row: SalesRow }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={row.name} size={36} square />
      <span className="min-w-0">
        <span className="block truncate font-sans text-[15px] font-medium text-ink">{row.name}</span>
        <span className="block truncate text-[13px] leading-4 text-ink-secondary [font-variant-numeric:lining-nums_tabular-nums]">{whoLine(row)}</span>
      </span>
    </span>
  )
}

function Actions({ row, busy, onEmail, onWhatsapp, stacked = false }: {
  row: SalesRow; busy: boolean; onEmail: () => void; onWhatsapp: () => void; stacked?: boolean
}) {
  const mail = emailButton(row.email)
  const wa = row.whatsapp
  const base = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 font-sans text-[12px] font-bold uppercase tracking-[1px] whitespace-nowrap'
  return (
    <div className={stacked ? 'grid grid-cols-2 gap-2' : 'flex items-center justify-end gap-2'}>
      {wa ? (
        <a
          href={whatsappHref(wa, row.name)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onWhatsapp}
          className={`${base} bg-secondary text-white hover:bg-green-d focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary`}
        >
          <WhatsAppGlyph size={14} />WhatsApp<span className="sr-only"> a {row.name}</span>
        </a>
      ) : (
        <span className={`${base} cursor-default bg-surface-muted text-ink-tertiary`}>Sin celular</span>
      )}
      {mail && (
        <Button
          variant="outline"
          size="sm"
          disabled={!mail.enabled || busy}
          isLoading={busy}
          onClick={onEmail}
          aria-label={`${mail.label}: ${row.name}`}
          className="h-9! px-4! text-[12px]!"
        >
          {mail.label}
        </Button>
      )}
    </div>
  )
}

