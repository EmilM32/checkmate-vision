"use client"

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { DEFAULT_POSITION } from "chess.js"
import type { EngineScore } from "@/context/engine-context"
import type { MoveClassification } from "@/lib/chess/classification"
import {
  EMPTY_GAME_META,
  type GameMeta,
  type ParsedGame,
} from "@/lib/chess/fen-pgn"
import {
  branchVariation,
  clearVariation,
  losesVariationMoves,
  navigateToEnd,
  navigateToPly,
  navigateToVariation,
  playLine,
  playMove,
  positionFromFen,
  positionFromParsedGame,
  positionFromSnapshot,
  restoreVariation,
  type ReplacedVariation,
  stepPosition,
  stepVariationPosition,
} from "@/lib/chess/game-line"

export { getCurrentLine } from "@/lib/chess/game-line"

// ── Types ──

export type MoveEntry = {
  san: string
  fen: string
  scoreBefore: EngineScore
  scoreAfter: EngineScore
  delta: number | null
  classification: MoveClassification | null
  // Mover's remaining clock time in seconds (from PGN `[%clk]` comments).
  clock?: number | null
  // The engine's preferred move in the position before (UCI) and its score,
  // from game analysis.
  bestMove?: string | null
  bestScore?: EngineScore
}

export type MoveAnalysisPatch = {
  scoreBefore: EngineScore
  scoreAfter: EngineScore
  delta: number | null
  classification: MoveClassification | null
  bestMove?: string | null
  bestScore?: EngineScore
}

// A side line played from the main line: its moves follow the first
// `branchIndex` moves of the game. One variation is kept at a time.
export type Variation = {
  branchIndex: number
  moves: MoveEntry[]
}

export type GameState = {
  initialFen: string
  fen: string
  // The main line (the loaded or played game).
  history: MoveEntry[]
  // Position on the main line; while in a variation, its branch point.
  currentMoveIndex: number
  turn: "w" | "b"
  meta: GameMeta
  variation: Variation | null
  // Variation moves shown on the board, or null while on the main line.
  variationIndex: number | null
}

export const initialGameState: GameState = {
  initialFen: DEFAULT_POSITION,
  fen: DEFAULT_POSITION,
  history: [],
  currentMoveIndex: 0,
  turn: "w",
  meta: EMPTY_GAME_META,
  variation: null,
  variationIndex: null,
}

// ── Reducer ──

type GameAction =
  | { type: "PLAY_MOVE"; from: string; to: string; promotion?: string }
  | { type: "PLAY_LINE"; moves: string[] }
  | { type: "GO_TO_MOVE"; index: number }
  | { type: "GO_TO_VARIATION"; index: number }
  | { type: "STEP"; delta: number }
  | { type: "STEP_VARIATION"; delta: number }
  | { type: "GO_TO_END" }
  | { type: "DELETE_VARIATION" }
  | { type: "START_VARIATION"; branchIndex: number; uci: string }
  | { type: "RESTORE_VARIATION"; replaced: ReplacedVariation }
  | { type: "NEW_GAME" }
  | { type: "LOAD_PGN"; parsed: ParsedGame }
  | { type: "SET_FEN"; fen: string }
  | { type: "RESTORE"; snapshot: GameState }
  | {
      type: "ANNOTATE_MOVE"
      index: number
      patch: MoveAnalysisPatch
      expectedFen?: string
    }
  | {
      type: "ANNOTATE_VARIATION_MOVE"
      index: number
      patch: MoveAnalysisPatch
      expectedFen: string
    }

// Annotations arrive asynchronously from the engine, sometimes several before
// React re-renders, so they are applied to the latest state in the reducer.
function annotateHistory(
  state: GameState,
  index: number,
  patch: MoveAnalysisPatch,
  expectedFen?: string
): GameState {
  const move = state.history[index - 1]
  if (!move) return state
  // Analysis computed for a position that is no longer at this index
  // (the game changed meanwhile) must not be attached to another move.
  if (expectedFen !== undefined && move.fen !== expectedFen) return state

  const history = [...state.history]
  history[index - 1] = { ...move, ...patch }
  return { ...state, history }
}

function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "PLAY_MOVE":
      return playMove(state, action.from, action.to, action.promotion) ?? state
    case "PLAY_LINE":
      return playLine(state, action.moves) ?? state
    case "GO_TO_MOVE":
      return navigateToPly(state, action.index)
    case "GO_TO_VARIATION":
      return navigateToVariation(state, action.index)
    case "STEP":
      return stepPosition(state, action.delta)
    case "STEP_VARIATION":
      return stepVariationPosition(state, action.delta)
    case "GO_TO_END":
      return navigateToEnd(state)
    case "DELETE_VARIATION":
      return clearVariation(state)
    case "START_VARIATION":
      return branchVariation(state, action.branchIndex, action.uci) ?? state
    case "RESTORE_VARIATION":
      return restoreVariation(state, action.replaced)
    case "NEW_GAME":
      return state === initialGameState ? state : initialGameState
    case "LOAD_PGN":
      return positionFromParsedGame(action.parsed)
    case "SET_FEN":
      return positionFromFen(action.fen) ?? state
    case "RESTORE":
      return positionFromSnapshot(action.snapshot) ?? state
    case "ANNOTATE_MOVE":
      return annotateHistory(
        state,
        action.index,
        action.patch,
        action.expectedFen
      )
    case "ANNOTATE_VARIATION_MOVE": {
      const { variation } = state
      const move = variation?.moves[action.index - 1]
      // The variation may have been replaced while the engine searched.
      if (!variation || !move || move.fen !== action.expectedFen) return state
      const moves = [...variation.moves]
      moves[action.index - 1] = { ...move, ...action.patch }
      return { ...state, variation: { ...variation, moves } }
    }
  }
}

// ── Context ──

type GameContextValue = {
  state: GameState
  // `shownFen` is the position on the caller's board. A step may be waiting
  // for a render; a move meant for the old position is then refused.
  // `offerUndo` keeps a variation that the move replaces.
  makeMove: (
    from: string,
    to: string,
    promotion?: string,
    shownFen?: string,
    offerUndo?: boolean
  ) => boolean
  // Plays UCI moves from the starting position, next to the game that is there.
  // A variation that they replace can be brought back.
  playLine: (moves: string[]) => boolean
  // The last move with `offerUndo` replaced a variation.
  canRestoreVariation: boolean
  restoreReplacedVariation: () => void
  annotateMove: (
    index: number,
    patch: MoveAnalysisPatch,
    expectedFen?: string
  ) => void
  annotateVariationMove: (
    index: number,
    patch: MoveAnalysisPatch,
    expectedFen: string
  ) => void
  setPositionFromFen: (fen: string) => boolean
  loadPgnGame: (parsed: ParsedGame) => boolean
  undo: () => void
  // Main-line position; leaves a variation (which stays listed).
  goToMove: (index: number) => void
  goToVariationMove: (index: number) => void
  stepForward: () => void
  stepBack: () => void
  goToEnd: () => void
  deleteVariation: () => void
  // Starts a variation with a UCI move from main-line position `branchIndex`.
  startVariation: (branchIndex: number, uci: string) => boolean
  newGame: () => void
  restoreState: (snapshot: GameState) => boolean
}

const GameContext = createContext<GameContextValue | null>(null)

type Store = {
  state: GameState
  // The latest one is last.
  replaced: ReplacedVariation[]
}

const initialStore: Store = { state: initialGameState, replaced: [] }

export function GameProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState(initialStore)
  const { state } = store
  const canRestoreVariation = store.replaced.length > 0
  // The latest state, ahead of React until it renders. Every change goes
  // through `apply`, so a move right after a step, or a second move in the
  // same turn, starts from the position that step or move led to.
  const storeRef = useRef(store)

  const apply = useCallback((action: GameAction, offerUndo = false) => {
    const { state: before, replaced } = storeRef.current
    const after = gameReducer(before, action)
    if (after === before) return false
    const next = { state: after, replaced }
    if (action.type === "RESTORE_VARIATION") {
      next.replaced = replaced.slice(0, -1)
    } else if (losesVariationMoves(before, after)) {
      // Another way to replace or delete the variation, or another game: the
      // kept ones no longer lead back from what is on the board.
      next.replaced = offerUndo ? [...replaced, before] : []
    }
    storeRef.current = next
    setStore(next)
    return true
  }, [])

  const makeMove = useCallback(
    (
      from: string,
      to: string,
      promotion?: string,
      shownFen?: string,
      offerUndo?: boolean
    ): boolean => {
      if (shownFen !== undefined && shownFen !== storeRef.current.state.fen) {
        return false
      }
      return apply({ type: "PLAY_MOVE", from, to, promotion }, offerUndo)
    },
    [apply]
  )

  const playLineFromStart = useCallback(
    (moves: string[]) => apply({ type: "PLAY_LINE", moves }, true),
    [apply]
  )

  const restoreReplacedVariation = useCallback(() => {
    const replaced = storeRef.current.replaced.at(-1)
    if (replaced) apply({ type: "RESTORE_VARIATION", replaced })
  }, [apply])

  const annotateMove = useCallback(
    (index: number, patch: MoveAnalysisPatch, expectedFen?: string) => {
      apply({ type: "ANNOTATE_MOVE", index, patch, expectedFen })
    },
    [apply]
  )

  const annotateVariationMove = useCallback(
    (index: number, patch: MoveAnalysisPatch, expectedFen: string) => {
      apply({ type: "ANNOTATE_VARIATION_MOVE", index, patch, expectedFen })
    },
    [apply]
  )

  const setPositionFromFen = useCallback(
    (fen: string) => apply({ type: "SET_FEN", fen }),
    [apply]
  )

  const loadPgnGame = useCallback(
    (parsed: ParsedGame): boolean => {
      try {
        return apply({ type: "LOAD_PGN", parsed })
      } catch {
        return false
      }
    },
    [apply]
  )

  const goToMove = useCallback(
    (index: number) => {
      apply({ type: "GO_TO_MOVE", index })
    },
    [apply]
  )

  const goToVariationMove = useCallback(
    (index: number) => {
      apply({ type: "GO_TO_VARIATION", index })
    },
    [apply]
  )

  const stepForward = useCallback(() => {
    apply({ type: "STEP", delta: 1 })
  }, [apply])

  const stepBack = useCallback(() => {
    apply({ type: "STEP", delta: -1 })
  }, [apply])

  const goToEnd = useCallback(() => {
    apply({ type: "GO_TO_END" })
  }, [apply])

  const deleteVariation = useCallback(() => {
    apply({ type: "DELETE_VARIATION" })
  }, [apply])

  const startVariation = useCallback(
    (branchIndex: number, uci: string) =>
      apply({ type: "START_VARIATION", branchIndex, uci }),
    [apply]
  )

  const undo = useCallback(() => {
    apply({ type: "STEP", delta: -1 })
  }, [apply])

  const newGame = useCallback(() => {
    apply({ type: "NEW_GAME" })
  }, [apply])

  const restoreState = useCallback(
    (snapshot: GameState) => apply({ type: "RESTORE", snapshot }),
    [apply]
  )

  const value = useMemo<GameContextValue>(
    () => ({
      state,
      makeMove,
      playLine: playLineFromStart,
      canRestoreVariation,
      restoreReplacedVariation,
      annotateMove,
      annotateVariationMove,
      setPositionFromFen,
      loadPgnGame,
      undo,
      goToMove,
      goToVariationMove,
      stepForward,
      stepBack,
      goToEnd,
      deleteVariation,
      startVariation,
      newGame,
      restoreState,
    }),
    [
      state,
      makeMove,
      playLineFromStart,
      canRestoreVariation,
      restoreReplacedVariation,
      annotateMove,
      annotateVariationMove,
      setPositionFromFen,
      loadPgnGame,
      undo,
      goToMove,
      goToVariationMove,
      stepForward,
      stepBack,
      goToEnd,
      deleteVariation,
      startVariation,
      newGame,
      restoreState,
    ]
  )

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>
}

export function useGameContext() {
  const context = useContext(GameContext)

  if (!context) {
    throw new Error("useGameContext must be used within GameProvider")
  }

  return context
}
