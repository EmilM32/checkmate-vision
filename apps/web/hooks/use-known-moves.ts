"use client"

import { useMemo } from "react"
import { Chess } from "chess.js"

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

export type EngineRank = 1 | 2 | 3

/** What the engine and the game say about a move. */
export type MoveMark = {
  /** Its place among the lines of the engine. */
  engine: EngineRank | null
  /** It is the next move of the game or of the variation on the board. */
  played: boolean
}

const NO_MOVES: KnownMove[] = []

/** "34%", or "<1%" for a move that is played, but rarely. */
export function formatShare(share: number): string {
  return share > 0 && share < 0.01 ? "<1%" : `${Math.round(100 * share)}%`
}

function toSan(fen: string, uci: string): string | null {
  try {
    return new Chess(fen).move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4],
    }).san
  } catch {
    // The engine can still be on the position before.
    return null
  }
}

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

  const inVariation = state.variation !== null && state.variationIndex !== null
  const next = inVariation
    ? state.variation!.moves[state.variationIndex!]
    : state.history[state.currentMoveIndex]
  const playedSan = next?.san ?? null
  const hasEngine = uiState.engineEnabled && moves.length > 0
  // A new score comes many times a second, mostly for the same moves.
  const engineMoves = hasEngine
    ? engineState.pvLines.map(({ id, pv }) => `${id}${pv[0] ?? ""}`).join(" ")
    : ""
  const { marks, outside } = useMemo(() => {
    const ranks = new Map(
      engineMoves
        .split(" ")
        .filter((move) => move.length > 1)
        .map((move) => [move.slice(1), Number(move[0]) as EngineRank])
    )
    const marks = new Map<string, MoveMark>()
    for (const { uci, san } of moves) {
      const engine = ranks.get(uci) ?? null
      const played = san === playedSan
      if (engine || played) marks.set(uci, { engine, played })
      ranks.delete(uci)
    }
    const [best] = [...ranks].sort(([, a], [, b]) => a - b)
    const san = best ? toSan(state.fen, best[0]) : null
    return {
      marks,
      outside:
        best && san
          ? {
              uci: best[0],
              san,
              mark: { engine: best[1], played: san === playedSan },
            }
          : null,
    }
  }, [engineMoves, moves, playedSan, state.fen])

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

  const percent = (part: number) => Math.round(100 * part)

  return {
    moves,
    /** By UCI, only for the moves that have one. */
    marks,
    /** The best move of the engine that is not a known one. */
    outside,
    hasEngine,
    /** What the marks say, for a tooltip and for screen readers. */
    describeMark: ({ engine, played }: MoveMark) =>
      [
        engine ? t("opening.engineMove", { rank: engine }) : "",
        played
          ? t(inVariation ? "opening.playedInVariation" : "opening.played")
          : "",
      ].filter(Boolean),
    /** How often the move is played, and how those games end. */
    describeGames: ({ share, games, results }: KnownMove) =>
      [
        share === null
          ? t("opening.fewGames", { count: games })
          : t("opening.share", { share: formatShare(share) }),
        results
          ? t("opening.results", {
              white: percent(results.white),
              draws: percent(results.draws),
              black: percent(results.black),
            })
          : "",
      ].filter(Boolean),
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
