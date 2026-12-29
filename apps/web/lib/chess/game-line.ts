import { Chess, DEFAULT_POSITION } from "chess.js"

import type { GameState, MoveEntry, Variation } from "@/context/game-context"
import {
  EMPTY_GAME_META,
  type GameMeta,
  type ParsedGame,
  validateFen,
} from "@/lib/chess/fen-pgn"
import { positionKey } from "@/lib/chess/position-key.mjs"

// The fields that describe which line is on the board. `fen` and `turn` are
// derived from them.
export type GameLine = {
  history: MoveEntry[]
  currentMoveIndex: number
  initialFen: string
  meta: GameMeta
  variation: Variation | null
  variationIndex: number | null
}

/** The standard starting position with no moves: nothing to analyze yet. */
export function isEmptyBoard(
  state: Pick<GameState, "history" | "initialFen">
): boolean {
  return state.history.length === 0 && state.initialFen === DEFAULT_POSITION
}

/** The game does not begin at the standard starting position. */
export function startsFromSetup(state: Pick<GameState, "initialFen">): boolean {
  return state.initialFen !== DEFAULT_POSITION
}

/** The moves leading to the shown position, main line or variation. */
export function getCurrentLine(
  state: Pick<
    GameState,
    "history" | "currentMoveIndex" | "variation" | "variationIndex"
  >
): MoveEntry[] {
  const { history, currentMoveIndex, variation, variationIndex } = state
  if (variation && variationIndex !== null) {
    return [
      ...history.slice(0, variation.branchIndex),
      ...variation.moves.slice(0, variationIndex),
    ]
  }
  return history.slice(0, currentMoveIndex)
}

function newMoveEntry(san: string, fen: string): MoveEntry {
  return {
    san,
    fen,
    scoreBefore: null,
    scoreAfter: null,
    delta: null,
    classification: null,
  }
}

function fenAt(line: GameLine): string {
  const moves = getCurrentLine(line)
  if (moves.length === 0) return line.initialFen
  return moves[moves.length - 1]?.fen || line.initialFen
}

function turnOf(fen: string): "w" | "b" {
  return fen.split(" ")[1] === "b" ? "b" : "w"
}

export function deriveState(line: GameLine): GameState {
  const fen = fenAt(line)
  return {
    initialFen: line.initialFen,
    fen,
    history: line.history,
    currentMoveIndex: line.currentMoveIndex,
    turn: turnOf(fen),
    meta: line.meta,
    variation: line.variation,
    variationIndex: line.variationIndex,
  }
}

/**
 * The line ends on the shown position, which stands there for the third time.
 * Compares the stored FENs, so a step does not replay the game. Mid-game a
 * repetition only allows a claim, and a game that has another result in its
 * PGN was not drawn, so neither counts.
 */
export function isDrawnByRepetition(state: GameState): boolean {
  const { history, variation, variationIndex, meta } = state
  const inVariation = variation !== null && variationIndex !== null
  const lineLength = inVariation
    ? variation.branchIndex + variation.moves.length
    : history.length
  const moves = getCurrentLine(state)
  if (moves.length < lineLength) return false
  if (!inVariation && meta.result && meta.result !== "1/2-1/2") return false

  const shown = positionKey(state.fen)
  const line = [state.initialFen, ...moves.map((move) => move.fen)]
  return line.filter((fen) => positionKey(fen) === shown).length >= 3
}

export function navigateToPly(state: GameState, index: number): GameState {
  const clamped = Math.max(0, Math.min(index, state.history.length))
  if (clamped === state.currentMoveIndex && state.variationIndex === null) {
    return state
  }
  return deriveState({
    ...state,
    currentMoveIndex: clamped,
    variationIndex: null,
  })
}

export function navigateToVariation(
  state: GameState,
  index: number
): GameState {
  const { variation } = state
  if (!variation) return state
  // Variation move 0 is its branch point on the main line.
  if (index <= 0) return navigateToPly(state, variation.branchIndex)
  const clamped = Math.min(index, variation.moves.length)
  if (
    clamped === state.variationIndex &&
    state.currentMoveIndex === variation.branchIndex
  ) {
    return state
  }
  return deriveState({
    ...state,
    currentMoveIndex: variation.branchIndex,
    variationIndex: clamped,
  })
}

export function stepVariationPosition(
  state: GameState,
  delta: number
): GameState {
  if (state.variation === null || state.variationIndex === null) return state
  return navigateToVariation(state, state.variationIndex + delta)
}

export function stepPosition(state: GameState, delta: number): GameState {
  if (state.variation !== null && state.variationIndex !== null) {
    return stepVariationPosition(state, delta)
  }
  return navigateToPly(state, state.currentMoveIndex + delta)
}

export function navigateToEnd(state: GameState): GameState {
  if (state.variation && state.variationIndex !== null) {
    return navigateToVariation(state, state.variation.moves.length)
  }
  return navigateToPly(state, state.history.length)
}

function lineAfterMove(state: GameState, entry: MoveEntry): GameLine {
  const { history, currentMoveIndex, variation, variationIndex } = state
  const base: GameLine = {
    history,
    currentMoveIndex,
    initialFen: state.initialFen,
    meta: state.meta,
    variation,
    variationIndex,
  }

  if (variation && variationIndex !== null) {
    if (variation.moves[variationIndex]?.san === entry.san) {
      return { ...base, variationIndex: variationIndex + 1 }
    }
    const moves = [...variation.moves.slice(0, variationIndex), entry]
    return {
      ...base,
      variation: { branchIndex: variation.branchIndex, moves },
      variationIndex: moves.length,
    }
  }

  if (currentMoveIndex === history.length) {
    // At the end of the game the move continues the main line, and the
    // loaded game's result no longer applies.
    return {
      ...base,
      history: [...history, entry],
      currentMoveIndex: history.length + 1,
      meta: { ...state.meta, result: null },
    }
  }

  if (history[currentMoveIndex]?.san === entry.san) {
    return { ...base, currentMoveIndex: currentMoveIndex + 1 }
  }

  // The first move of the variation goes into it, and keeps its other moves.
  if (
    variation?.branchIndex === currentMoveIndex &&
    variation.moves[0]?.san === entry.san
  ) {
    return { ...base, variationIndex: 1 }
  }

  // A different move mid-game starts a variation; the game is kept.
  return {
    ...base,
    variation: { branchIndex: currentMoveIndex, moves: [entry] },
    variationIndex: 1,
  }
}

export function playMove(
  state: GameState,
  from: string,
  to: string,
  promotion?: string
): GameState | null {
  try {
    const chess = new Chess(state.fen)
    const played = chess.move({ from, to, promotion })
    if (!played) return null
    return deriveState(
      lineAfterMove(state, newMoveEntry(played.san, played.after))
    )
  } catch {
    return null
  }
}

/**
 * Plays a line in UCI from the starting position. A game stays: the line goes
 * along it and leaves it as a variation. Only a position set up from FEN, which
 * the line cannot reach, is replaced.
 */
export function playLine(state: GameState, moves: string[]): GameState | null {
  let next: GameState | null = startsFromSetup(state)
    ? positionFromFen(DEFAULT_POSITION)
    : navigateToPly(state, 0)
  for (const uci of moves) {
    if (!next) return null
    next = playMove(next, uci.slice(0, 2), uci.slice(2, 4), uci[4])
  }
  return next
}

export function branchVariation(
  state: GameState,
  branchIndex: number,
  uci: string
): GameState | null {
  if (branchIndex < 0 || branchIndex > state.history.length) return null
  const fen =
    branchIndex === 0
      ? state.initialFen
      : (state.history[branchIndex - 1]?.fen ?? state.initialFen)
  try {
    const chess = new Chess(fen)
    const played = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4],
    })
    if (!played) return null
    return deriveState({
      ...state,
      currentMoveIndex: branchIndex,
      variation: {
        branchIndex,
        moves: [newMoveEntry(played.san, played.after)],
      },
      variationIndex: 1,
    })
  } catch {
    return null
  }
}

/** What a new variation took the place of, and where the player was then. */
export type ReplacedVariation = Pick<
  GameState,
  "currentMoveIndex" | "variation" | "variationIndex"
>

/** Some moves of the variation in `before` are gone in `after`. */
export function losesVariationMoves(
  before: GameState,
  after: GameState
): boolean {
  if (!before.variation || before.variation === after.variation) return false
  return (
    before.variation.branchIndex !== after.variation?.branchIndex ||
    before.variation.moves.some(
      ({ fen }, index) => after.variation?.moves[index]?.fen !== fen
    )
  )
}

export function restoreVariation(
  state: GameState,
  { currentMoveIndex, variation, variationIndex }: ReplacedVariation
): GameState {
  return deriveState({ ...state, currentMoveIndex, variation, variationIndex })
}

export function clearVariation(state: GameState): GameState {
  const { variation } = state
  if (!variation) return state
  return deriveState({
    ...state,
    currentMoveIndex:
      state.variationIndex !== null
        ? variation.branchIndex
        : state.currentMoveIndex,
    variation: null,
    variationIndex: null,
  })
}

export function positionFromFen(fen: string): GameState | null {
  try {
    const chess = new Chess()
    chess.load(fen)
    return deriveState({
      history: [],
      currentMoveIndex: 0,
      initialFen: chess.fen(),
      meta: EMPTY_GAME_META,
      variation: null,
      variationIndex: null,
    })
  } catch {
    return null
  }
}

export function positionFromParsedGame(parsed: ParsedGame): GameState {
  const history: MoveEntry[] = parsed.moves.map((move) => ({
    san: move.san,
    fen: move.fen,
    scoreBefore: null,
    scoreAfter: null,
    delta: null,
    classification: null,
    clock: move.clock,
  }))
  return deriveState({
    history,
    currentMoveIndex: history.length,
    initialFen: parsed.initialFen,
    meta: parsed.meta,
    variation: null,
    variationIndex: null,
  })
}

export function positionFromSnapshot(snapshot: GameState): GameState | null {
  try {
    const clampedMoveIndex = Math.max(
      0,
      Math.min(snapshot.currentMoveIndex, snapshot.history.length)
    )
    // Sessions saved before variations existed have none.
    const variation =
      snapshot.variation &&
      snapshot.variation.branchIndex <= snapshot.history.length
        ? snapshot.variation
        : null
    const variationIndex =
      variation && snapshot.variationIndex !== null
        ? Math.max(
            1,
            Math.min(snapshot.variationIndex ?? 0, variation.moves.length)
          )
        : null
    const line: GameLine = {
      history: snapshot.history,
      currentMoveIndex:
        variation && variationIndex !== null
          ? variation.branchIndex
          : clampedMoveIndex,
      initialFen: snapshot.initialFen,
      // Sessions saved before game metadata existed have no `meta`.
      meta: snapshot.meta ?? EMPTY_GAME_META,
      variation,
      variationIndex: variation ? variationIndex : null,
    }
    return validateFen(fenAt(line)).ok ? deriveState(line) : null
  } catch {
    return null
  }
}
