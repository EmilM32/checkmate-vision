import type { Opening, OpeningBook } from "@/lib/chess/openings"

export type OpeningLine = {
  /** The last name on the line: not every known position has its own. */
  opening: Opening | null
  /**
   * How many moves lead to the last known position, or null when the line has
   * none. A line can leave the book and come back by another order of moves.
   */
  lastKnown: number | null
}

/** Finds a line in the book by its positions, the initial one first. */
export function findOpeningLine(
  book: OpeningBook,
  fens: string[]
): OpeningLine {
  const line: OpeningLine = { opening: null, lastKnown: null }
  fens.forEach((fen, index) => {
    const position = book.find(fen)
    if (!position) return
    line.lastKnown = index
    line.opening = position.opening ?? line.opening
  })
  return line
}
