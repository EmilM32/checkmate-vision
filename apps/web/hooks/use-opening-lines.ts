"use client"

import { useMemo } from "react"

import { getCurrentLine } from "@/context/game-context"
import { useGame } from "@/hooks/use-game"
import { useOpeningBook } from "@/hooks/use-opening-book"
import { isEmptyBoard } from "@/lib/chess/game-line"
import { findOpeningLine } from "@/lib/chess/opening-line"

/** The opening of the game, of its variation and of the shown position. */
export function useOpeningLines() {
  const { state } = useGame()
  const { initialFen, history, variation } = state
  const { book, failed, retry } = useOpeningBook(!isEmptyBoard(state))

  const lines = useMemo(() => {
    if (!book) return null
    const find = (moves: { fen: string }[]) => ({
      ...findOpeningLine(book, [initialFen, ...moves.map(({ fen }) => fen)]),
      length: moves.length,
    })
    return {
      game: find(history),
      variation: variation
        ? find([...history.slice(0, variation.branchIndex), ...variation.moves])
        : null,
    }
  }, [book, initialFen, history, variation])

  const shown = useMemo(
    () =>
      book
        ? findOpeningLine(book, [
            initialFen,
            ...getCurrentLine(state).map(({ fen }) => fen),
          ])
        : null,
    [book, initialFen, state]
  )

  return { lines, shown, failed, retry }
}

/** The number of moves after which a line is unknown, if it gets there. */
export function getEndOfKnown(
  line: { lastKnown: number | null; length: number } | null | undefined
): number | null {
  if (!line || line.lastKnown === line.length) return null
  return line.lastKnown
}
