// DISC-36b — «Recibo» / «Recibo PDF» in a Pagos row (drawn C6, L103). Opens the buyer's own Stripe invoice or receipt in a new tab.
// The tab is opened on the tap itself (a browser only allows that straight from a tap) and pointed at the address when the server
// answers. Where the server says there is none, the link goes away; where it could not ask, our own Spanish line says try later.
import { useState } from 'react'
import { toast } from 'sonner'
import { RECEIPT_WORDS, fetchReceiptUrl, type ReceiptRefusal } from '../lib/paymentReceipt'

export default function ReceiptLink({ paymentId, label, className }: { paymentId: string; label: string; className: string }) {
  const [asking, setAsking] = useState(false)
  const [gone, setGone] = useState(false)
  if (gone) return null

  async function open() {
    if (asking) return
    setAsking(true)
    const tab = window.open('about:blank', '_blank')
    try {
      const url = await fetchReceiptUrl(paymentId)
      if (tab) { tab.opener = null; tab.location.href = url } else window.open(url, '_blank', 'noopener')
    } catch (err) {
      tab?.close()
      if ((err as ReceiptRefusal | null)?.kind === 'none') setGone(true)
      else toast.error(RECEIPT_WORDS.later)
    } finally {
      setAsking(false)
    }
  }

  return (
    <button type="button" onClick={() => void open()} aria-busy={asking} className={className}>{label}</button>
  )
}
