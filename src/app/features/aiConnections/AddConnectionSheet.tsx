import { useEffect, useState } from 'react'
import { Copy, Lock } from 'lucide-react'
import { Modal } from '@/app/components/ui'
import { mcpSpikeBaseUrl } from '@/app/features/aiConnect/mcpSpike'
import type { AiProvider } from '@/app/features/aiHelp/aiConnectionWords'
import { ADD, ADD_TABS, CHATGPT_TAB_LISTED } from './aiConnectionsWords'
import { BTN_MAIN, BTN_OUTLINE } from './ConnectionsParts'

/** The address an AI pastes (the MCP server's), or null where there is none (production, until the server ships). */
export function connectorAddress(base: string | null = mcpSpikeBaseUrl()): string | null {
  return base ? `${base}/mcp` : null
}

/** The tabs offered: ChatGPT only once Oqupa is listed there (V-08). */
export function visibleTabs(chatgptListed: boolean = CHATGPT_TAB_LISTED) {
  return ADD_TABS.filter((t) => t.id !== 'chatgpt' || chatgptListed)
}

/**
 * «Agregar una conexión» (w-ia-add, w-ia-add-chatgpt, w-ia-add-other). A connection is never made from Oqupa: it
 * starts in the AI. This sheet teaches the steps and gives the address to paste, with COPIAR.
 */
export default function AddConnectionSheet({ open, onClose, initial = 'claude', address = connectorAddress(), chatgptListed = CHATGPT_TAB_LISTED }: {
  open: boolean
  onClose: () => void
  initial?: AiProvider
  address?: string | null
  chatgptListed?: boolean
}) {
  const tabs = visibleTabs(chatgptListed)
  const first = tabs.some((t) => t.id === initial) ? initial : tabs[0]!.id
  const [tab, setTab] = useState<AiProvider>(first)
  const [copied, setCopied] = useState(false)
  useEffect(() => { if (open) { setTab(first); setCopied(false) } }, [open, first])

  const t = tabs.find((x) => x.id === tab) ?? tabs[0]!

  async function copy() {
    if (!address) return
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // The address is shown in the box and can be selected by hand.
    }
  }

  return (
    <Modal isOpen={open} onClose={onClose} title={ADD.title} placement="sheet" size="lg">
      <p className="-mt-1 font-sans text-sm text-ink-secondary">{ADD.sub}</p>
      <div role="tablist" aria-label={ADD.tabsLabel} className="mt-4 flex flex-wrap gap-2">
        {tabs.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={x.id === t.id} onClick={() => setTab(x.id)}
            className={`min-h-11 rounded-full px-4 font-sans text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
              x.id === t.id ? 'bg-secondary text-white' : 'bg-white text-ink inset-ring-[1.5px] inset-ring-[#CFCFCF] hover:bg-green-soft'}`}>
            {x.tab}
          </button>
        ))}
      </div>
      <ol className="mt-5 flex flex-col gap-4">
        {t.steps.map((parts, i) => (
          <li key={i} className="flex gap-3">
            <span aria-hidden="true" className="mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-full bg-green-soft font-sans text-[13px] font-medium text-green-d">{i + 1}</span>
            <div className="min-w-0 flex-1 font-sans text-[15px] leading-[22px] text-ink">
              <p>{parts.map((p, k) => (typeof p === 'string' ? <span key={k}>{p}</span> : <strong key={k} className="font-medium">{p.b}</strong>))}</p>
              {i === 1 && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <code data-testid="connector-address" className="min-h-11 min-w-0 flex-1 select-all break-all rounded-xl bg-surface-muted px-3 py-3 font-sans text-[14px] text-ink">
                    {address ?? ADD.noAddress}
                  </code>
                  {address && (
                    <button type="button" onClick={() => void copy()} className={`${BTN_OUTLINE} !min-h-11 gap-1.5 !px-4 !text-[13px]`} aria-live="polite">
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      {copied ? ADD.copied : ADD.copy}
                    </button>
                  )}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 font-sans text-[13px] text-ink-secondary">{t.condition}</p>
      <p className="mt-2 flex items-center gap-2 rounded-xl bg-green-soft px-3 py-2.5 font-sans text-[14px] text-ink">
        <Lock className="h-4 w-4 flex-none text-secondary" aria-hidden="true" />{ADD.password}
      </p>
      <button type="button" onClick={onClose} className={`${BTN_MAIN} mt-5 w-full`}>{ADD.done}</button>
    </Modal>
  )
}
