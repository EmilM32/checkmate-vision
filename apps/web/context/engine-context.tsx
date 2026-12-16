"use client"

import {
  createContext,
  useContext,
  useMemo,
  useReducer,
  useState,
  type Dispatch,
  type ReactNode,
} from "react"
import { useGameContext } from "@/context/game-context"
import type { ParsedBestMove, ParsedInfoLine } from "@/lib/engine/types"

// ── Types ──

export type EngineScore =
  { type: "cp"; value: number } | { type: "mate"; value: number } | null

export type EngineLine = {
  id: 1 | 2 | 3
  score: EngineScore
  pv: string[]
}

export type BatchAnalysisItem = {
  moveIndex: number
  fen: string
  fenBefore: string
}

export type BatchAnalysisStatus =
  "idle" | "running" | "done" | "cancelled" | "error"

export type BatchAnalysisState = {
  requestId: number
  queue: BatchAnalysisItem[]
  total: number
  completed: number
  currentMoveIndex: number | null
  status: BatchAnalysisStatus
  cancelRequested: boolean
  lastError: string | null
}

export type EngineState = {
  evaluation: EngineScore
  // Side to move in the position `evaluation` was calculated for.
  // A mate score of 0 has no sign. The board's side changes one render
  // before that score is cleared, so the bar must not read the live turn.
  evaluationTurn: "w" | "b" | null
  depth: number
  nps: number
  bestMove: string | null
  pvLines: EngineLine[]
  isAnalyzing: boolean
  // Depth of cached lines on display; live output below it is not shown,
  // so a fresh search does not replace deep cached lines with shallow ones.
  cachedDepth: number
  guessRevealed: boolean
  batch: BatchAnalysisState
  // i18n key of the last engine failure (load timeout, worker crash).
  error: string | null
  retryRequested: boolean
}

// Only user choices are persisted: engine output is recomputed as soon as
// the engine runs again, and a persisted batch could not resume anyway.
export type PersistableEngineState = Pick<EngineState, "guessRevealed">

export const initialEngineState: EngineState = {
  evaluation: null,
  evaluationTurn: null,
  depth: 0,
  nps: 0,
  bestMove: null,
  pvLines: [],
  isAnalyzing: false,
  cachedDepth: 0,
  guessRevealed: false,
  batch: {
    requestId: 0,
    queue: [],
    total: 0,
    completed: 0,
    currentMoveIndex: null,
    status: "idle",
    cancelRequested: false,
    lastError: null,
  },
  error: null,
  retryRequested: false,
}

// ── Actions ──

export type EngineAction =
  | { type: "ENGINE_START_ANALYSIS" }
  | { type: "ENGINE_NEW_POSITION" }
  | { type: "ENGINE_OUTPUT"; info: ParsedInfoLine; sideToMove: "w" | "b" }
  | { type: "ENGINE_BESTMOVE"; bestMove: ParsedBestMove }
  | {
      type: "ENGINE_TERMINAL_POSITION"
      score: EngineScore
      sideToMove: "w" | "b"
    }
  | {
      type: "ENGINE_SHOW_CACHED"
      depth: number
      lines: EngineLine[]
      // The cached search is final; no live search follows.
      final: boolean
      sideToMove: "w" | "b"
    }
  | { type: "ENGINE_READY" }
  | { type: "ENGINE_ERROR"; error: string }
  | { type: "ENGINE_RETRY_REQUEST" }
  | { type: "ENGINE_REVEAL_ANALYSIS" }
  | { type: "ENGINE_CONCEAL_ANALYSIS" }
  | {
      type: "ENGINE_BATCH_REQUEST"
      requestId: number
      queue: BatchAnalysisItem[]
    }
  | {
      type: "ENGINE_BATCH_PROGRESS"
      completed: number
      currentMoveIndex: number | null
    }
  | { type: "ENGINE_BATCH_DONE" }
  | { type: "ENGINE_BATCH_CANCEL_REQUEST" }
  | { type: "ENGINE_BATCH_CANCELLED" }
  | { type: "ENGINE_BATCH_ERROR"; error: string }
  | { type: "ENGINE_BATCH_CLEAR" }
  | { type: "ENGINE_RESTORE_STATE"; payload: PersistableEngineState }
  | { type: "ENGINE_LIVE_RESET" }
  | { type: "ENGINE_RESET" }

// ── Constants ──

const MIN_EVAL_DISPLAY_DEPTH = 8

// ── Reducer ──

export function engineReducer(
  state: EngineState,
  action: EngineAction
): EngineState {
  switch (action.type) {
    case "ENGINE_START_ANALYSIS":
      return {
        ...state,
        isAnalyzing: true,
        depth: 0,
        nps: 0,
        pvLines: [],
        bestMove: null,
        cachedDepth: 0,
        guessRevealed: false,
      }

    case "ENGINE_NEW_POSITION": {
      // Same object when the live view is already cleared, so a later arrow
      // does not render the engine tree again.
      const isAnalyzing = state.error ? false : true
      if (
        state.evaluation === null &&
        state.evaluationTurn === null &&
        state.depth === 0 &&
        state.nps === 0 &&
        state.bestMove === null &&
        state.cachedDepth === 0 &&
        !state.guessRevealed &&
        state.pvLines.length === 0 &&
        state.isAnalyzing === isAnalyzing
      ) {
        return state
      }
      return {
        ...state,
        evaluation: null,
        evaluationTurn: null,
        depth: 0,
        nps: 0,
        pvLines: [],
        bestMove: null,
        cachedDepth: 0,
        guessRevealed: false,
        isAnalyzing,
      }
    }

    case "ENGINE_OUTPUT": {
      const { info } = action
      if (info.depth < state.cachedDepth) {
        return { ...state, nps: info.nps }
      }

      const newLines = [...state.pvLines]
      const lineIndex = newLines.findIndex((l) => l.id === info.multipv)
      const newLine: EngineLine = {
        id: info.multipv,
        score: info.score,
        pv: info.pv,
      }

      if (lineIndex >= 0) {
        newLines[lineIndex] = newLine
      } else {
        newLines.push(newLine)
        newLines.sort((a, b) => a.id - b.id)
      }

      const shouldUpdateEval =
        info.multipv === 1 && info.score && info.depth >= MIN_EVAL_DISPLAY_DEPTH

      return {
        ...state,
        depth: info.depth,
        nps: info.nps,
        evaluation: shouldUpdateEval ? info.score : state.evaluation,
        evaluationTurn: shouldUpdateEval
          ? action.sideToMove
          : state.evaluationTurn,
        pvLines: newLines,
      }
    }

    case "ENGINE_SHOW_CACHED": {
      const cachedScore = action.lines[0]?.score ?? null
      return {
        ...state,
        depth: action.depth,
        nps: 0,
        pvLines: action.lines,
        evaluation: cachedScore ?? state.evaluation,
        evaluationTurn: cachedScore ? action.sideToMove : state.evaluationTurn,
        bestMove: action.lines[0]?.pv[0] ?? null,
        isAnalyzing: !action.final,
        cachedDepth: action.depth,
      }
    }

    case "ENGINE_TERMINAL_POSITION":
      return {
        ...state,
        evaluation: action.score,
        evaluationTurn: action.score ? action.sideToMove : null,
        depth: 0,
        nps: 0,
        pvLines: [],
        bestMove: null,
      }

    case "ENGINE_READY":
      return { ...state, error: null, retryRequested: false }

    case "ENGINE_ERROR":
      return {
        ...state,
        error: action.error,
        isAnalyzing: false,
        retryRequested: false,
        evaluation: null,
        evaluationTurn: null,
        depth: 0,
        nps: 0,
        bestMove: null,
        pvLines: [],
        cachedDepth: 0,
      }

    case "ENGINE_RETRY_REQUEST":
      return { ...state, retryRequested: true }

    case "ENGINE_BESTMOVE":
      return {
        ...state,
        bestMove: action.bestMove.move,
        isAnalyzing: false,
      }

    case "ENGINE_REVEAL_ANALYSIS":
      return {
        ...state,
        guessRevealed: true,
      }

    case "ENGINE_CONCEAL_ANALYSIS":
      if (!state.guessRevealed) return state
      return {
        ...state,
        guessRevealed: false,
      }

    case "ENGINE_BATCH_REQUEST":
      return {
        ...state,
        batch: {
          requestId: action.requestId,
          queue: action.queue,
          total: action.queue.length,
          completed: 0,
          currentMoveIndex: null,
          status: action.queue.length > 0 ? "running" : "idle",
          cancelRequested: false,
          lastError: null,
        },
      }

    case "ENGINE_BATCH_PROGRESS":
      return {
        ...state,
        batch: {
          ...state.batch,
          completed: action.completed,
          currentMoveIndex: action.currentMoveIndex,
          status: "running",
        },
      }

    case "ENGINE_BATCH_DONE":
      return {
        ...state,
        batch: {
          ...state.batch,
          completed: state.batch.total,
          currentMoveIndex: null,
          status: "done",
          cancelRequested: false,
        },
      }

    case "ENGINE_BATCH_CANCEL_REQUEST":
      return {
        ...state,
        batch: {
          ...state.batch,
          cancelRequested: true,
        },
      }

    case "ENGINE_BATCH_CANCELLED":
      return {
        ...state,
        batch: {
          ...state.batch,
          currentMoveIndex: null,
          status: "cancelled",
          cancelRequested: false,
        },
      }

    case "ENGINE_BATCH_ERROR":
      return {
        ...state,
        batch: {
          ...state.batch,
          currentMoveIndex: null,
          status: "error",
          cancelRequested: false,
          lastError: action.error,
        },
      }

    case "ENGINE_BATCH_CLEAR":
      return {
        ...state,
        batch: {
          requestId: 0,
          queue: [],
          total: 0,
          completed: 0,
          currentMoveIndex: null,
          status: "idle",
          cancelRequested: false,
          lastError: null,
        },
      }

    case "ENGINE_RESTORE_STATE":
      // Sessions saved by earlier versions also carry engine output; ignore it.
      return {
        ...state,
        guessRevealed: action.payload.guessRevealed === true,
        isAnalyzing: false,
      }

    case "ENGINE_LIVE_RESET":
      // The live engine stopped; game analysis runs in its own workers and
      // carries on. Keep the failure visible until the engine starts again.
      return {
        ...initialEngineState,
        batch: state.batch,
        error: state.error,
      }

    case "ENGINE_RESET":
      // Keep the failure visible until the engine starts successfully.
      return { ...initialEngineState, error: state.error }
  }
}

// ── Context ──

type EngineContextValue = {
  state: EngineState
  dispatch: Dispatch<EngineAction>
}

const EngineContext = createContext<EngineContextValue | null>(null)

export function EngineProvider({ children }: { children: ReactNode }) {
  const fen = useGameContext().state.fen
  const [state, dispatch] = useReducer(engineReducer, initialEngineState)
  // Clear the live score while rendering the new position. A layout effect
  // would commit the game, then the engine, and an effect would commit again
  // to conceal guess mode. ENGINE_NEW_POSITION already conceals it.
  const [trackedFen, setTrackedFen] = useState(fen)
  if (fen !== trackedFen) {
    setTrackedFen(fen)
    const next = engineReducer(state, { type: "ENGINE_NEW_POSITION" })
    if (next !== state) dispatch({ type: "ENGINE_NEW_POSITION" })
  }

  const value = useMemo(() => ({ state, dispatch }), [state, dispatch])

  return (
    <EngineContext.Provider value={value}>{children}</EngineContext.Provider>
  )
}

export function useEngineContext() {
  const context = useContext(EngineContext)

  if (!context) {
    throw new Error("useEngineContext must be used within EngineProvider")
  }

  return context
}
