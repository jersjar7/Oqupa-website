// VAR-01 — "get the app" without getting in the way (concept m-w-getapp,
// m-w-getapp-ios).
//
// Android: a slim strip inside the page, never a full-screen interstitial
// (Google ranks those pages lower). Never on the first page someone opens from
// a link; from the second page view on; once closed, away for 30 days.
// iPhone: Apple's own Smart App Banner from one meta tag, and nothing of ours,
// so there is never a second banner. Safari decides when to show it and
// remembers when it was closed.
import { useEffect } from 'react'
import { GOOGLE_PLAY_URL } from '@/lib/appStoreLinks'

export const APP_STORE_ID = '6758535934'
export const ANDROID_PACKAGE = 'com.oqupa.app'

export const VIEWS_KEY = 'oqupa.pageViews'
export const DISMISSED_KEY = 'oqupa.getAppDismissedAt'
export const DISMISS_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

export function isAndroid(ua: string): boolean {
  return /Android/i.test(ua)
}

/** One more page seen in this visit (sessionStorage: a new visit from a link starts again at 1). */
export function countPageView(): number {
  try {
    const n = (Number(sessionStorage.getItem(VIEWS_KEY)) || 0) + 1
    sessionStorage.setItem(VIEWS_KEY, String(n))
    return n
  } catch {
    // Storage blocked: never show the strip rather than show it on the first page.
    return 0
  }
}

export function dismissedRecently(now = Date.now()): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISSED_KEY))
    return Boolean(at) && now - at < DISMISS_DAYS * DAY_MS
  } catch {
    // Storage blocked: the X could not be remembered, so do not nag.
    return true
  }
}

export function rememberDismissal(now = Date.now()) {
  try {
    localStorage.setItem(DISMISSED_KEY, String(now))
  } catch {
    // Nothing to do: the strip closes for this page anyway.
  }
}

/** Whether the Android strip shows on this page view. */
export function shouldShowStrip(o: { ua: string; pageView: number; now?: number }): boolean {
  return isAndroid(o.ua) && o.pageView >= 2 && !dismissedRecently(o.now)
}

/**
 * One smart link for ABRIR: the app if installed (it opens oqupa.com/property/…
 * links itself), otherwise Google Play. Other pages have no screen in the app
 * to open, so they go to Google Play, which shows "Abrir" when it is installed.
 */
export function openAppHref(pathname: string): string {
  if (pathname.startsWith('/property/')) {
    return `intent://oqupa.com${pathname}#Intent;scheme=https;package=${ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(GOOGLE_PLAY_URL)};end`
  }
  return GOOGLE_PLAY_URL
}

/**
 * Apple's Smart App Banner: `<meta name="apple-itunes-app">`, added while the
 * switch is on and removed when it is off. `app-argument` hands the app the
 * page the person is on.
 */
export function useSmartAppBanner(on: boolean, pathname: string) {
  useEffect(() => {
    if (!on) return
    const meta = document.createElement('meta')
    meta.name = 'apple-itunes-app'
    meta.content = `app-id=${APP_STORE_ID}, app-argument=https://oqupa.com${pathname}`
    meta.setAttribute('data-var01', '')
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [on, pathname])
}
