import { getOpeningName } from "@/lib/chess/opening-names"
import type { NamedOpening } from "@/lib/chess/openings"

export type OpeningIndex = { opening: NamedOpening; words: string[] }[]

/** Lower case words without accents: "Grünfeld" and "grunfeld" are the same. */
function toWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}|['’]/gu, "")
    .replace(/ł/g, "l")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/** Keeps the order of `openings`, and with it the most played ones first. */
export function* indexOpenings(
  openings: NamedOpening[]
): Generator<void, OpeningIndex> {
  const index: OpeningIndex = []
  for (const opening of openings) {
    // Names in both languages, whichever the interface has.
    const polish = getOpeningName(opening.name, "pl").family
    const words = toWords(`${opening.eco} ${opening.name} ${polish}`)
    index.push({ opening, words })
    if (index.length % 100 === 0) yield
  }
  return index
}

/** The openings in which every word of the query begins some word. */
export function searchOpenings(
  index: OpeningIndex,
  query: string
): NamedOpening[] {
  const wanted = toWords(query)
  if (wanted.length === 0) return []
  return index
    .filter(({ words }) =>
      wanted.every((start) => words.some((word) => word.startsWith(start)))
    )
    .map(({ opening }) => opening)
}
