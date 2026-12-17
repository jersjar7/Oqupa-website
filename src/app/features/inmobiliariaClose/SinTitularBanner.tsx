// PLN-03 — the notice at the top of a member's home (/app) when her
// inmobiliaria has no titular (concept F79 w-resumen-notitular; 03 §2.2 "Sin
// titular — the one definition": the same words for every member, one action,
// SOY REPRESENTANTE LEGAL), and the heir's (F80 w-resumen-heir): the person a
// titular chose sees «Terminar de aceptar», which opens ACC-12's hand-over.
//
// Behind `inmobiliarias` + `titularExit` (ACC-12's hand-over is the only way
// an inmobiliaria loses its titular). Off: nothing is read.
//
// Where they differ from the drawing (missing-designs, 2026-12-17):
//   - the deleted titular's name is not readable by the team, so F79's
//     «Carla Zapata eliminó su cuenta» reads «Su titular eliminó su cuenta»;
//   - F80 draws the heir after the titular's account went, but until she
//     accepts (or day 7) the titular still is one (03 §2.2, the one rule for
//     the 7 days), so the heir's title says when it goes, in the words of the
//     team's own notice;
//   - SOY REPRESENTANTE LEGAL writes to Oqupa's team by email: no server
//     request exists yet for the team's check (12 Q29).
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { TriangleAlert } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { FOCUS_RING } from '@/app/components/ui/states'
import { SUPPORT_EMAIL } from '@/app/features/help/helpModel'
import { previewHandover } from '@/app/features/titular/titularHandoverService'
import { firstName } from '@/app/features/negocio/lib/negocioNumbers'
import { readInmStatus } from './closeService'
import { useTitularNoticeOn } from './closeSwitches'
import { NOTITULAR_BODY, NOTITULAR_NEXT, heirLine, heirTitle, notitularTitle } from './closeWords'

// Most members are nobody's heir: remember that answer for a while, per tab
// (hostile review: the preview is a callable, not a cheap read).
const NO_HANDOVER_MS = 10 * 60 * 1000
const noHandoverKey = (uid: string) => `pln03.noHandover.${uid}`
function recentlyNoHandover(uid: string): boolean {
  try {
    const at = Number(sessionStorage.getItem(noHandoverKey(uid)))
    return Number.isFinite(at) && at > 0 && Date.now() - at < NO_HANDOVER_MS
  } catch { return false }
}
function rememberNoHandover(uid: string): void {
  try { sessionStorage.setItem(noHandoverKey(uid), String(Date.now())) } catch { /* private mode: ask again next time */ }
}

type Notice =
  | { kind: 'heir'; fromName: string; deleteAt: number | null }
  | { kind: 'notitular' }

// The concept buttons (Button's `main` and `outline`, size sm), as links.
const BTN = `inline-flex h-[46px] shrink-0 select-none items-center justify-center self-start whitespace-nowrap rounded-full px-[18px] font-sans text-button-sm font-bold uppercase tracking-[1px] transition-colors duration-150 ${FOCUS_RING}`

export default function SinTitularBanner({ inmId, inmName, className = '' }: { inmId: string; inmName: string; className?: string }) {
  const on = useTitularNoticeOn()
  const uid = useAuthStore((st: { firebaseUser: { uid: string } | null }) => st.firebaseUser?.uid ?? null)
  const [notice, setNotice] = useState<Notice | null>(null)

  useEffect(() => {
    if (!on) return
    let live = true
    void (async () => {
      // The status alone answers most members at once; the heir check (a
      // callable) is asked at most once per NO_HANDOVER_MS in this tab.
      const status = await readInmStatus(inmId)
      if (!live) return
      setNotice(status === 'sin_titular' ? { kind: 'notitular' } : null)
      if (uid && recentlyNoHandover(uid)) return
      const handover = await previewHandover()
      if (!live) return
      if (handover.status === 'ok' && handover.inmName === inmName) {
        setNotice({ kind: 'heir', fromName: handover.fromName, deleteAt: handover.deleteAt })
      } else if (uid && handover.status === 'refused') {
        rememberNoHandover(uid)
      }
    })()
    return () => { live = false }
  }, [on, uid, inmId, inmName])

  if (!on || !notice) return null
  const heir = notice.kind === 'heir'
  const title = heir ? heirTitle(notice.fromName, notice.deleteAt) : notitularTitle(inmName)
  const mail = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Soy representante legal de ${inmName}`)}`

  return (
    <section
      role="region"
      aria-label={title}
      className={`flex flex-col gap-3 rounded-[20px] bg-yellow-soft px-5 py-4 sm:flex-row sm:items-start sm:gap-3.5 ${className}`}
    >
      <TriangleAlert aria-hidden="true" className="hidden h-6 w-6 shrink-0 text-ink sm:block" strokeWidth={2} />
      <div className="min-w-0 flex-1">
        <p className="flex items-start gap-2 font-sans text-[16.5px] font-medium leading-6 text-ink">
          <TriangleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 sm:hidden" strokeWidth={2} />
          <span>{title}</span>
        </p>
        {heir ? (
          <p className="mt-1.5 text-[15px] leading-[21px] text-ink">
            <b className="font-medium">{heirLine(firstName(notice.fromName) || notice.fromName)}</b> <span>Al aceptar, lo eres.</span>
          </p>
        ) : (
          <>
            <p className="mt-0.5 text-[15px] leading-[21px] text-ink">{NOTITULAR_BODY}</p>
            <p className="mt-1.5 text-[15px] leading-[21px] text-ink">{NOTITULAR_NEXT}</p>
          </>
        )}
      </div>
      {heir ? (
        <Link to="/app/titular" className={`${BTN} bg-secondary text-white hover:bg-green-d`}>Terminar de aceptar</Link>
      ) : (
        <a href={mail} className={`${BTN} bg-white text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft`}>Soy representante legal</a>
      )}
    </section>
  )
}
