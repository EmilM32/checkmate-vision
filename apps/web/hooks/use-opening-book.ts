"use client"

import { createLazyModule, useLazyModule } from "@/hooks/use-lazy-module"
import { indexOpenings } from "@/lib/chess/opening-search"
import { loadOpeningBook, type OpeningBook } from "@/lib/chess/openings"
import { runInSlices } from "@/lib/slices"

let loaded: Promise<OpeningBook> | null = null

// Over 100 KB gzipped, so it is not part of the first page load.
async function download(): Promise<OpeningBook> {
  const [{ default: data }, { default: games }] = await Promise.all([
    import("@/lib/chess/openings-data.json"),
    import("@/lib/chess/openings-games.json"),
  ])
  return loadOpeningBook(data, games)
}

/** One book for both modules below; after a failure it can be tried again. */
function getBook(): Promise<OpeningBook> {
  loaded ??= download().catch((error: unknown) => {
    loaded = null
    throw error
  })
  return loaded
}

const openingBook = createLazyModule(getBook)

const openingIndex = createLazyModule(async () => {
  const book = await getBook()
  const named = await runInSlices(book.listNamed())
  return runInSlices(indexOpenings(named))
})

/** Known openings, downloaded once `active` is set. */
export function useOpeningBook(active: boolean) {
  const { module, failed, retry } = useLazyModule(openingBook, active)
  return { book: module, failed, retry }
}

/** The names of the openings, ready for a search. */
export function useOpeningIndex(active: boolean) {
  const { module, failed, retry } = useLazyModule(openingIndex, active)
  return { index: module, failed, retry }
}
