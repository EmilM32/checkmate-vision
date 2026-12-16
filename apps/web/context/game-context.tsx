"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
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
  navigateToEnd,
  navigateToPly,
  navigateToVariation,
  playMove,
  positionFromFen,
  positionFromParsedGame,
  positionFromSnapshot,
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
  pgn: string
  // The main line (the loaded or played game).
  history: MoveEntry[]
  // Position on the main line; while in a variation, its branch point.
  currentMoveIndex: number
  turn: "w" | "b"
  isGameOver: boolean
  meta: GameMeta
  variation: Variation | null
  // Variation moves shown on the board, or null while on the main line.
  variationIndex: number | null
}

export const initialGameState: GameState = {
  initialFen: DEFAULT_POSITION,
  fen: DEFAULT_POSITION,
  pgn: "",
  history: [],
  currentMoveIndex: 0,
  turn: "w",
  isGameOver: false,
  meta: EMPTY_GAME_META,
  variation: null,
  variationIndex: null,
}

// ── Reducer ──

type GameAction =
  | { type: "SET_STATE"; payload: GameState }
  | { type: "PLAY_MOVE"; from: string; to: string; promotion?: string }
  | { type: "GO_TO_MOVE"; index: number }
  | { type: "GO_TO_VARIATION"; index: number }
  | { type: "STEP"; delta: number }
  | { type: "STEP_VARIATION"; delta: number }
  | { type: "GO_TO_END" }
  | { type: "DELETE_VARIATION" }
  | { type: "START_VARIATION"; branchIndex: number; uci: string }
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
    case "SET_STATE":
      return action.payload === state ? state : action.payload
    case "PLAY_MOVE":
      return playMove(state, action.from, action.to, action.promotion) ?? state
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
  makeMove: (from: string, to: string, promotion?: string) => boolean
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

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(gameReducer, initialGameState)
  // Lets a callback report success from the latest position, including a
  // second call in the same turn, without closing over a render. The handler
  // advances the ref itself; this effect catches up after React commits.
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])

  const makeMove = useCallback(
    (from: string, to: string, promotion?: string): boolean => {
      const next = playMove(stateRef.current, from, to, promotion)
      if (!next) return false
      stateRef.current = next
      dispatch({ type: "PLAY_MOVE", from, to, promotion })
      return true
    },
    []
  )

  const annotateMove = useCallback(
    (index: number, patch: MoveAnalysisPatch, expectedFen?: string) => {
      dispatch({ type: "ANNOTATE_MOVE", index, patch, expectedFen })
    },
    []
  )

  const annotateVariationMove = useCallback(
    (index: number, patch: MoveAnalysisPatch, expectedFen: string) => {
      dispatch({ type: "ANNOTATE_VARIATION_MOVE", index, patch, expectedFen })
    },
    []
  )

  const setPositionFromFen = useCallback((fen: string): boolean => {
    const next = positionFromFen(fen)
    if (!next) return false
    stateRef.current = next
    dispatch({ type: "SET_FEN", fen })
    return true
  }, [])

  const loadPgnGame = useCallback((parsed: ParsedGame): boolean => {
    try {
      stateRef.current = positionFromParsedGame(parsed)
      dispatch({ type: "LOAD_PGN", parsed })
      return true
    } catch {
      return false
    }
  }, [])

  const goToMove = useCallback((index: number) => {
    dispatch({ type: "GO_TO_MOVE", index })
  }, [])

  const goToVariationMove = useCallback((index: number) => {
    dispatch({ type: "GO_TO_VARIATION", index })
  }, [])

  const stepForward = useCallback(() => {
    dispatch({ type: "STEP", delta: 1 })
  }, [])

  const stepBack = useCallback(() => {
    dispatch({ type: "STEP", delta: -1 })
  }, [])

  const goToEnd = useCallback(() => {
    dispatch({ type: "GO_TO_END" })
  }, [])

  const deleteVariation = useCallback(() => {
    dispatch({ type: "DELETE_VARIATION" })
  }, [])

  const startVariation = useCallback(
    (branchIndex: number, uci: string): boolean => {
      const next = branchVariation(stateRef.current, branchIndex, uci)
      if (!next) return false
      stateRef.current = next
      dispatch({ type: "START_VARIATION", branchIndex, uci })
      return true
    },
    []
  )

  const undo = useCallback(() => {
    dispatch({ type: "STEP", delta: -1 })
  }, [])

  const newGame = useCallback(() => {
    dispatch({ type: "NEW_GAME" })
  }, [])

  const restoreState = useCallback((snapshot: GameState): boolean => {
    const next = positionFromSnapshot(snapshot)
    if (!next) return false
    stateRef.current = next
    dispatch({ type: "RESTORE", snapshot })
    return true
  }, [])

  const value = useMemo<GameContextValue>(
    () => ({
      state,
      makeMove,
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
