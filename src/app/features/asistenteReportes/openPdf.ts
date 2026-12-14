// ASI-04 — opening a report's PDF. The tab opens on the click itself (a tab
// opened after the server answers is stopped by pop-up blockers), then goes
// to the short-lived link; it closes again when nothing comes back. When the
// browser blocked even that tab, the link comes back (`blocked`) for a tap.
import { reportPdfUrl, type Failure } from './reportesService'

type Prep = () => Promise<{ ok: true; reportId: string } | Failure>

export async function openPdf(uid: string, prep: Prep): Promise<{ ok: true; blocked: string | null } | Failure> {
  const tab = window.open('', '_blank')
  const fail = (f: Failure) => {
    tab?.close()
    return f
  }
  const p = await prep()
  if (!p.ok) return fail(p)
  const link = await reportPdfUrl(uid, p.reportId)
  if (!link.ok) return fail(link)
  if (!tab) return { ok: true, blocked: link.url }
  tab.opener = null
  tab.location.href = link.url
  return { ok: true, blocked: null }
}
