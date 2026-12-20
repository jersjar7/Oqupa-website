// LAND-STYLE — the landing page's buttons are the site's own concept buttons (Button.tsx): the same
// colours, hover and press, on a router link or a picture button. 14 px Gotham Bold, UPPERCASE, 1 px tracking.
import { conceptButtonLook } from '@/app/components/ui/Button'

const SIZE = 'h-12 px-6 text-[14px] leading-none'
/** Green fill. */
export const BTN_MAIN = `${conceptButtonLook('main')} ${SIZE}`
/** Green outline. */
export const BTN_OUTLINE = `${conceptButtonLook('outline')} ${SIZE}`
/** Orange fill, white text: only the closing band and the phone's PUBLICAR GRATIS. */
export const BTN_PUBLISH = `${conceptButtonLook('publish')} ${SIZE}`
/** Cream outline on a green band. */
export const BTN_ON_GREEN = `${conceptButtonLook('ghost')} ${SIZE} text-white! inset-ring-[1.5px] inset-ring-white hover:bg-white/10!`
/** The app-store badges: ink pills. */
export const BTN_INK = `${conceptButtonLook('main')} ${SIZE} bg-ink! hover:bg-ink-secondary!`
/** A quiet text action: green, Bold, uppercase, underlined. */
export const TEXT_LINK = 'inline-flex cursor-pointer items-center font-sans text-[14px] font-bold uppercase leading-none tracking-[1px] text-secondary underline decoration-2 underline-offset-[6px] hover:text-secondary-hover'

// The phone's sizes: 13 px Bold, a 48 px pill.
const M_SIZE = 'h-12 px-5 text-[13px] leading-none'
export const M_MAIN = `${conceptButtonLook('main')} ${M_SIZE}`
export const M_OUTLINE = `${conceptButtonLook('outline')} ${M_SIZE}`
export const M_PUBLISH = `${conceptButtonLook('publish')} ${M_SIZE}`
export const M_ON_GREEN = `${conceptButtonLook('ghost')} ${M_SIZE} text-white! inset-ring-[1.5px] inset-ring-white hover:bg-white/10!`
export const M_INK = `${conceptButtonLook('main')} ${M_SIZE} bg-ink! hover:bg-ink-secondary!`
/** The small ENTRAR pill in the phone's top bar. */
export const M_BAR_ENTRAR = `${conceptButtonLook('outline')} h-9 px-4 text-[12px] leading-none`
