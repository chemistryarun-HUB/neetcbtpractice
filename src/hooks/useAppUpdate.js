import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

// A tab left open keeps running the build it was opened with, however many
// deploys ago that was: a student could still see papers that newer code hides.
// Moving to another page is the moment nothing typed or answered can be lost, so
// that is when the live build is checked and, if it is newer, loaded.
const CHECK_EVERY = 2 * 60 * 1000
const DONE_KEY = 'neetcbt_updated_to'
// These pages start or resume a test as they open; never reload under them.
const TEST_PAGES = /^\/student\/(test|paper|gseb)\//

const entryScript = doc => doc.querySelector('script[type="module"][src*="index"], script[type="module"][src*="main"]')?.getAttribute('src') || null
let checkedAt = Date.now()

export function useAppUpdate() {
  const { pathname } = useLocation()

  useEffect(() => {
    if (TEST_PAGES.test(pathname) || Date.now() - checkedAt < CHECK_EVERY) return
    checkedAt = Date.now()
    // Leaving the page, or a slow answer, calls it off until the next move.
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3000)
    fetch(import.meta.env.BASE_URL, { cache: 'no-store', signal: controller.signal })
      .then(res => (res.ok ? res.text() : null))
      .then(html => {
        if (!html || controller.signal.aborted) return
        const live = entryScript(new DOMParser().parseFromString(html, 'text/html'))
        if (!live || live === entryScript(document)) return
        // Once per build, so a cached old page can't make it reload again and again.
        if (sessionStorage.getItem(DONE_KEY) === live) return
        sessionStorage.setItem(DONE_KEY, live)
        window.location.reload()
      })
      .catch(() => { /* offline, or storage blocked: carry on with this build */ })
      .finally(() => clearTimeout(timer))
    return () => { clearTimeout(timer); controller.abort() }
  }, [pathname])
}
