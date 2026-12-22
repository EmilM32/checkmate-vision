import { ENGINE_URL, ENGINE_WASM_URL } from "@/lib/engine/engine-url"

// A page that is never idle still gets the files, just later.
const IDLE_TIMEOUT_MS = 5_000
// For browsers without `requestIdleCallback`.
const FALLBACK_DELAY_MS = 1_500

type NavigatorWithConnection = Navigator & {
  connection?: { saveData?: boolean }
}

// Fills the HTTP cache, so the worker starts from it: the files are served as
// immutable. Nothing depends on this; if it fails, the worker downloads them.
async function download(url: string) {
  try {
    const response = await fetch(url, { priority: "low" })
    // The browser may stop a download whose body nobody reads.
    await response.arrayBuffer()
  } catch {
    // Reported when the user turns the engine on.
  }
}

function downloadWhenIdle(): () => void {
  const start = () => {
    void download(ENGINE_URL)
    void download(ENGINE_WASM_URL)
  }
  if (typeof window.requestIdleCallback !== "function") {
    const timer = window.setTimeout(start, FALLBACK_DELAY_MS)
    return () => window.clearTimeout(timer)
  }
  const handle = window.requestIdleCallback(start, { timeout: IDLE_TIMEOUT_MS })
  return () => window.cancelIdleCallback(handle)
}

/**
 * Downloads the engine files in the background once the page has loaded and
 * the browser is idle, without starting the engine. Does nothing when the user
 * asked the browser to save data. Returns a function that calls it off.
 */
export function prefetchEngine(): () => void {
  if ((navigator as NavigatorWithConnection).connection?.saveData) {
    return () => {}
  }
  if (document.readyState === "complete") return downloadWhenIdle()

  let cancel = () => {}
  const onLoad = () => {
    cancel = downloadWhenIdle()
  }
  window.addEventListener("load", onLoad, { once: true })
  return () => {
    window.removeEventListener("load", onLoad)
    cancel()
  }
}
