// STU-UX-NAV — the app shell's shape while the session is read (1–3 s on a cold open): the side menu's column and the top bar draw at
// once and only the content waits, in the page's own skeleton when the page has one (Estudio IA). Before, a cold open showed a blank
// cream page with a spinner, then the shell, then a generic list, then the page (staging 2026-12-24). The sizes copy DashboardShell,
// Sidebar (220 px column), Topbar / PhoneProHeader (their heights) and the bottom tab bar; change one, change this.
import { useLocation } from 'react-router-dom'
import { estudioSkeletonFor } from '@/app/features/studioVideo/skeletons'
import { Spinner } from '@/app/components/ui'
import { SkeletonBlock } from '@/app/components/ui/EmptyState'

export default function ShellSkeleton() {
  const { pathname } = useLocation()
  const content = estudioSkeletonFor(pathname)
  const tabs = !/^\/app\/estudio\/(video|creando)\//.test(pathname) // as phonePro: these screens draw no tab bar
  return (
    <div data-testid="shell-skeleton" className="h-screen flex flex-col overflow-hidden md:[--app-sidebar-w:220px]">
      <div className="flex-1 flex bg-background min-h-0">
        <aside aria-hidden="true" data-testid="shell-sidebar" className="hidden md:flex w-[220px] shrink-0 flex-col gap-3 border-r border-border bg-white px-4 py-5">
            {/* The side menu's logo, account and rows, shimmering until the menu itself draws. */}
            <SkeletonBlock className="h-6 w-24 rounded-md" />
            <SkeletonBlock className="mt-4 h-10 w-full rounded-xl" />
            {Array.from({ length: 9 }, (_, i) => <SkeletonBlock key={i} className="mt-1 h-4 w-[70%] rounded-md" />)}
          </aside>
        <div className="oq-page-bg flex-1 flex flex-col min-w-0 min-h-0">
          <div aria-hidden="true" className="h-[65px] shrink-0 border-b border-border bg-white md:h-[69px] md:bg-cream/90" />
          <main className="flex-1 overflow-y-auto pb-[calc(5rem+env(safe-area-inset-bottom,0px))] md:pb-0">
            {content ?? <div className="flex h-full items-center justify-center"><Spinner size="lg" /></div>}
          </main>
        </div>
      </div>
      {tabs && <div aria-hidden="true" className="fixed inset-x-0 bottom-0 z-40 h-[calc(64px+env(safe-area-inset-bottom,0px))] border-t border-border bg-white md:hidden" />}
    </div>
  )
}
