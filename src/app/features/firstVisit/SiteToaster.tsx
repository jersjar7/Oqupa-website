// The site's one toaster (sonner). GAP-01 (m-w-locdenied): with the
// webFirstVisit switch on, toasts on a phone sit above the tab bar
// (--phone-tabbar is 0 without one); off, exactly as before.
import { Toaster } from 'sonner'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { FIRST_VISIT_SWITCH } from './firstVisit'

export function toasterMobileOffset(on: boolean): { bottom: string } | undefined {
  return on ? { bottom: 'calc(var(--phone-tabbar, 0px) + 16px)' } : undefined
}

export default function SiteToaster() {
  const on = useCapabilitySwitch(FIRST_VISIT_SWITCH)
  return (
    <Toaster
      position="bottom-left"
      mobileOffset={toasterMobileOffset(on)}
      toastOptions={{
        style: {
          fontFamily: "'Gotham', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
          borderRadius: '12px',
        },
        className: 'shadow-medium',
      }}
      richColors
      closeButton
    />
  )
}
