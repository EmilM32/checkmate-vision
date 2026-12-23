"use client"

import { useEffect, type RefObject } from "react"

/**
 * Keeps the keyboard and the screen reader in place when the control they are
 * on goes away, e.g. a start card button that loads a game. The browser would
 * drop focus to `body`. It goes to `landing`, or to the container itself,
 * which then needs `tabIndex={-1}`. Focus the user moved away stays there.
 */
export function useReturnFocus(
  containerRef: RefObject<HTMLElement | null>,
  landingRef: RefObject<HTMLElement | null> = containerRef
) {
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let last: Element | null = null

    const remember = (event: FocusEvent) => {
      last = event.target as Element
    }
    // Some browsers also send this for an element that is being removed, so
    // look again once the removal is over.
    const forget = (event: FocusEvent) => {
      setTimeout(() => {
        if (last === event.target && last?.isConnected) last = null
      })
    }
    const observer = new MutationObserver(() => {
      if (!last || last.isConnected) return
      last = null
      const active = document.activeElement
      if (active && active !== document.body) return
      const landing = landingRef.current ?? container
      landing.focus({ preventScroll: true })
      // A tap must not move the page; the keyboard has to see where it is.
      if (landing.matches(":focus-visible")) {
        landing.scrollIntoView({ block: "nearest" })
      }
    })

    container.addEventListener("focusin", remember)
    container.addEventListener("focusout", forget)
    observer.observe(container, { childList: true, subtree: true })
    return () => {
      container.removeEventListener("focusin", remember)
      container.removeEventListener("focusout", forget)
      observer.disconnect()
    }
  }, [containerRef, landingRef])
}
