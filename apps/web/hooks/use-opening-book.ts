"use client"

import { createLazyModule, useLazyModule } from "@/hooks/use-lazy-module"
import { createOpeningBook } from "@/lib/chess/openings"

// Over 100 KB gzipped, so it is not part of the first page load.
const openingBook = createLazyModule(async () => {
  const [{ default: data }, { default: games }] = await Promise.all([
    import("@/lib/chess/openings-data.json"),
    import("@/lib/chess/openings-games.json"),
  ])
  return createOpeningBook(data, games)
})

/** Known openings, downloaded once `active` is set. */
export function useOpeningBook(active: boolean) {
  const { module, failed, retry } = useLazyModule(openingBook, active)
  return { book: module, failed, retry }
}
