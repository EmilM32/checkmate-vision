import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ENGINE_URL, ENGINE_WASM_URL } from "@/lib/engine/engine-url"
import { prefetchEngine } from "@/lib/engine/prefetch-engine"

let readyState: DocumentReadyState
let runWhenIdle: (() => void) | null
const fetchFile = vi.fn()
const cancelIdle = vi.fn(() => {
  runWhenIdle = null
})

function setSaveData(saveData: boolean | undefined) {
  Object.defineProperty(navigator, "connection", {
    configurable: true,
    value: saveData === undefined ? undefined : { saveData },
  })
}

beforeEach(() => {
  readyState = "complete"
  runWhenIdle = null
  fetchFile.mockReset().mockImplementation(async () => new Response("file"))
  cancelIdle.mockClear()
  vi.spyOn(document, "readyState", "get").mockImplementation(() => readyState)
  vi.stubGlobal("fetch", fetchFile)
  vi.stubGlobal("requestIdleCallback", (callback: () => void) => {
    runWhenIdle = callback
    return 7
  })
  vi.stubGlobal("cancelIdleCallback", cancelIdle)
  setSaveData(undefined)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  setSaveData(undefined)
})

const requested = () => fetchFile.mock.calls.map(([url]) => url)

describe("prefetchEngine", () => {
  it("waits for the page to load and then for an idle moment", () => {
    readyState = "interactive"
    prefetchEngine()
    expect(runWhenIdle).toBeNull()

    window.dispatchEvent(new Event("load"))
    expect(fetchFile).not.toHaveBeenCalled()

    runWhenIdle!()
    expect(requested()).toEqual([ENGINE_URL, ENGINE_WASM_URL])
    expect(fetchFile).toHaveBeenCalledWith(ENGINE_WASM_URL, { priority: "low" })
  })

  it("does not wait for a load that has already happened", () => {
    prefetchEngine()
    expect(runWhenIdle).not.toBeNull()
  })

  it("leaves the files alone when the user saves data", () => {
    setSaveData(true)
    readyState = "interactive"
    prefetchEngine()
    window.dispatchEvent(new Event("load"))
    expect(runWhenIdle).toBeNull()

    readyState = "complete"
    prefetchEngine()
    expect(runWhenIdle).toBeNull()

    setSaveData(false)
    prefetchEngine()
    expect(runWhenIdle).not.toBeNull()
  })

  it("works without requestIdleCallback", () => {
    vi.useFakeTimers()
    vi.stubGlobal("requestIdleCallback", undefined)
    vi.stubGlobal("cancelIdleCallback", undefined)

    const cancel = prefetchEngine()
    cancel()
    vi.runAllTimers()
    expect(fetchFile).not.toHaveBeenCalled()

    prefetchEngine()
    expect(fetchFile).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(requested()).toEqual([ENGINE_URL, ENGINE_WASM_URL])
  })

  it("can be called off before and after the page loads", () => {
    readyState = "interactive"
    prefetchEngine()()
    window.dispatchEvent(new Event("load"))
    expect(runWhenIdle).toBeNull()

    const cancel = prefetchEngine()
    window.dispatchEvent(new Event("load"))
    cancel()
    expect(cancelIdle).toHaveBeenCalledWith(7)
    expect(runWhenIdle).toBeNull()
  })

  it("keeps a failed download to itself", async () => {
    // Vitest fails the run on an unhandled rejection.
    fetchFile.mockRejectedValue(new TypeError("offline"))
    prefetchEngine()
    runWhenIdle!()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(fetchFile).toHaveBeenCalledTimes(2)
  })
})
