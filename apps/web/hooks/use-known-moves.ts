"use client"

import { useMemo } from "react"

import { getCurrentLine } from "@/context/game-context"
import { useEngine } from "@/hooks/use-engine"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { useOpeningBook } from "@/hooks/use-opening-book"
import { useUI } from "@/hooks/use-ui"
import { formatPlyLabel, getMoveNumbering } from "@/lib/chess/move-numbering"
import { findOpeningLine } from "@/lib/chess/opening-line"
import { getOpeningName, type OpeningName } from "@/lib/chess/opening-names"
import type { OpeningMove } from "@/lib/chess/openings"

export type KnownMove = OpeningMove & {
  /** With its number: "4... Bg7". */
  label: string
  /** The name after the move; without its own it is the last one before. */
  name: OpeningName | null
  eco: string
}

const NO_MOVES: KnownMove[] = []

/**
 * The known moves from the shown position, and the rules for playing them. The
 * frame around the board and the list on a phone share it.
 */
export function useKnownMoves() {
  const { t, locale } = useI18n()
  const { state, makeMove, goToMove, goToVariationMove } = useGame()
  const { state: engineState } = useEngine()
  const { state: uiState } = useUI()
  const { book, failed, retry } = useOpeningBook(true)

  const covered = uiState.guessMode && !engineState.guessRevealed
  const position = useMemo(
    () => (book ? book.find(state.fen) : null),
    [book, state.fen]
  )
  const line = useMemo(
    () =>
      book
        ? findOpeningLine(book, [
            state.initialFen,
            ...getCurrentLine(state).map(({ fen }) => fen),
          ])
        : null,
    [book, state]
  )
  const lastOpening = line?.opening ?? null
  const moves = useMemo(() => {
    if (covered || !position) return NO_MOVES
    const number = formatPlyLabel(1, getMoveNumbering(state.fen))
    return position.moves.map((move): KnownMove => {
      const shown = move.opening ?? lastOpening
      return {
        ...move,
        label: `${number} ${move.san}`,
        name: shown ? getOpeningName(shown.name, locale) : null,
        eco: shown?.eco ?? "",
      }
    })
  }, [covered, position, lastOpening, locale, state.fen])

  /** Shown when there are no moves, except while the data downloads. */
  const message = covered
    ? t("opening.covered")
    : !book
      ? null
      : !position
        ? t("opening.outside")
        : moves.length === 0
          ? t("opening.lineEnd")
          : null

  const lastKnown = covered || position ? null : (line?.lastKnown ?? null)
  function goBack() {
    if (lastKnown === null) return
    const branch = state.variation?.branchIndex ?? 0
    if (state.variationIndex !== null && lastKnown > branch) {
      goToVariationMove(lastKnown - branch)
    } else {
      goToMove(lastKnown)
    }
  }

  return {
    moves,
    message,
    failed: failed && !covered,
    retry,
    /** To the last known position of the line, or null when it has none. */
    goBack: lastKnown === null ? null : goBack,
    /** False when the board already shows another position. */
    play: (uci: string) =>
      makeMove(uci.slice(0, 2), uci.slice(2, 4), uci[4], state.fen, true),
  }
}
