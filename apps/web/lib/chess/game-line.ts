import { Chess } from "chess.js"

import type { GameState, MoveEntry, Variation } from "@/context/game-context"
import {
  EMPTY_GAME_META,
  type GameMeta,
  type ParsedGame,
} from "@/lib/chess/fen-pgn"

// The fields that describe which line is on the board. `fen`, `turn` and
// `isGameOver` are derived; `pgn` is kept as last written and rebuilt only
// when the session is saved.
export type GameLine = {
  history: MoveEntry[]
  currentMoveIndex: number
  initialFen: string
  meta: GameMeta
  variation: Variation | null
  variationIndex: number | null
  pgn?: string
}

type ShownPosition = {
  fen: string
  turn: "w" | "b"
  isGameOver: boolean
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

// One position, not a replay of the game. The FEN carries checkmate,
// stalemate, material and the fifty-move clock. It does not carry the
// repetition list, so threefold repetition is not reported from here.
function gameOverAt(fen: string): boolean {
  try {
    return new Chess(fen).isGameOver()
  } catch {
    return false
  }
}

export function deriveState(line: GameLine, shown?: ShownPosition): GameState {
  const fen = shown?.fen ?? fenAt(line)
  return {
    initialFen: line.initialFen,
    fen,
    pgn: line.pgn ?? "",
    history: line.history,
    currentMoveIndex: line.currentMoveIndex,
    turn: shown?.turn ?? turnOf(fen),
    isGameOver: shown?.isGameOver ?? gameOverAt(fen),
    meta: line.meta,
    variation: line.variation,
    variationIndex: line.variationIndex,
  }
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
    pgn: state.pgn,
  }

  if (variation && variationIndex !== null) {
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
      lineAfterMove(state, newMoveEntry(played.san, played.after)),
      {
        fen: played.after,
        turn: chess.turn(),
        isGameOver: chess.isGameOver(),
      }
    )
  } catch {
    return null
  }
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
    return deriveState(
      {
        ...state,
        currentMoveIndex: branchIndex,
        variation: {
          branchIndex,
          moves: [newMoveEntry(played.san, played.after)],
        },
        variationIndex: 1,
      },
      {
        fen: played.after,
        turn: chess.turn(),
        isGameOver: chess.isGameOver(),
      }
    )
  } catch {
    return null
  }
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
    const normalized = chess.fen()
    return deriveState(
      {
        history: [],
        currentMoveIndex: 0,
        initialFen: normalized,
        meta: EMPTY_GAME_META,
        variation: null,
        variationIndex: null,
        pgn: "",
      },
      {
        fen: normalized,
        turn: chess.turn(),
        isGameOver: chess.isGameOver(),
      }
    )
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
    pgn: parsed.pgn,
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
      pgn: typeof snapshot.pgn === "string" ? snapshot.pgn : "",
    }
    const fen = fenAt(line)
    const chess = new Chess(fen)
    return deriveState(line, {
      fen,
      turn: chess.turn(),
      isGameOver: chess.isGameOver(),
    })
  } catch {
    return null
  }
}

// Full main line, including player headers. Called from the debounced
// session save, not while browsing. A variation stays on the session object;
// this string is the game itself.
export function buildPgn(state: GameState): string {
  try {
    const chess = new Chess(state.initialFen)
    const meta = state.meta
    if (meta?.white) chess.setHeader("White", meta.white)
    if (meta?.black) chess.setHeader("Black", meta.black)
    if (meta?.whiteElo) chess.setHeader("WhiteElo", meta.whiteElo)
    if (meta?.blackElo) chess.setHeader("BlackElo", meta.blackElo)
    for (const move of state.history) {
      if (!chess.move(move.san)) return state.pgn
    }
    if (meta?.result) chess.setHeader("Result", meta.result)
    return chess.pgn()
  } catch {
    return state.pgn
  }
}
