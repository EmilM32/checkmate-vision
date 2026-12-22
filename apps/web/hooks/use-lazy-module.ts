"use client"

import { useEffect, useSyncExternalStore } from "react"

type LazyState<T> = { module: T | null; failed: boolean }

const IDLE = { module: null, failed: false }

/**
 * Code that is downloaded on first use. Unlike `next/dynamic`, a failed
 * download is a state to render, not an error thrown through the whole page,
 * and it can be tried again.
 */
export function createLazyModule<T>(load: () => Promise<T>) {
  let state: LazyState<T> = IDLE
  let loading = false
  const listeners = new Set<() => void>()

  function set(next: LazyState<T>) {
    state = next
    listeners.forEach((listener) => listener())
  }

  function start() {
    if (loading || state.module) return
    loading = true
    if (state.failed) set(IDLE)
    load().then(
      (module) => {
        loading = false
        set({ module, failed: false })
      },
      () => {
        loading = false
        set({ module: null, failed: true })
      }
    )
  }

  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  return {
    subscribe,
    getState: () => state,
    getServerState: (): LazyState<T> => IDLE,
    start,
  }
}

/** Downloads the module once `active` is set; it stays loaded after that. */
export function useLazyModule<T>(
  lazy: ReturnType<typeof createLazyModule<T>>,
  active: boolean
) {
  const state = useSyncExternalStore(
    lazy.subscribe,
    lazy.getState,
    lazy.getServerState
  )

  useEffect(() => {
    if (active) lazy.start()
  }, [active, lazy])

  return { ...state, retry: lazy.start }
}
