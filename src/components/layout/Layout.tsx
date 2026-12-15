import { lazy, Suspense, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useScrollHeader } from '@/hooks/useScrollHeader'
import Header from '@/components/layout/Header'
import Footer from '@/components/layout/Footer'
import PageTransition from '@/app/components/ui/PageTransition'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'

// DISC-11: loaded the first time someone presses "Entrar".
const EntrarModal = lazy(() => import('@/app/features/entrar/EntrarModal'))

export default function Layout() {
  const location = useLocation()
  const { isScrolled, heroRef } = useScrollHeader()
  const entrarOpen = useEntrarStore((s) => s.isOpen)

  const isLanding = location.pathname === '/'
  const headerVariant = isLanding ? 'full' : 'minimal'
  // Non-landing pages have no hero element, so force compact header
  const effectiveIsScrolled = isLanding ? isScrolled : true

  // Scroll to top on route change
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        variant={headerVariant}
        isScrolled={effectiveIsScrolled}
      />

      <main className="flex-1">
        <PageTransition key={location.pathname}>
          <Outlet context={{ heroRef }} />
        </PageTransition>
      </main>

      {/* The explore page is a full-screen map: a footer behind it only ever
          showed through as a strip under the header (2026-10-25). */}
      {location.pathname !== '/explorar' && <Footer />}

      {/* DISC-11: "Entrar" opens over whatever page this is (webAccount switch). */}
      {entrarOpen && <Suspense fallback={null}><EntrarModal /></Suspense>}
    </div>
  )
}
