"use client"

import { useEffect, useRef } from "react"

import { useEngineContext } from "@/context/engine-context"
import { useGameContext } from "@/context/game-context"
import type { BatchAnalysisItem } from "@/context/engine-context"
import { buildMoveAnalysis } from "@/lib/chess/move-analysis"
import { analysisCache } from "@/lib/engine/analysis-cache"
import { ENGINE_URL } from "@/lib/engine/engine-url"
import {
  analyzeGamePositions,
  getGameAnalysisConcurrency,
} from "@/lib/engine/game-analysis"
import {
  EngineFailure,
  UciEngine,
  type EngineWorker,
  type SearchResult,
} from "@/lib/engine/uci-engine"

// Two lines are enough to tell an only move ("great"). A node budget with a
// cleared hash makes the result depend only on the position: a time limit
// (and a hash shared by whichever positions an engine happened to get)
// gave the same game accuracies 10+ points apart between runs. 500k nodes
// is about 1-2 s per position; the depth cap is never the binding limit.
const GAME_SEARCH = { depth: 30, nodes: 500_000, fresh: true }
const GAME_ENGINE_OPTIONS = {
  hashMb: 16,
  multiPv: 2,
  startTimeoutMs: 20_000,
}

function startGameEngine(signal: AbortSignal) {
  return UciEngine.start(
    () => new Worker(ENGINE_URL) as unknown as EngineWorker,
    GAME_ENGINE_OPTIONS,
    signal
  )
}

/**
 * Runs game ("batch") analysis requested through the engine context in a
 * pool of workers, separate from the live engine, and annotates each move
 * as soon as the positions before and after it are analysed.
 */
export function useGameAnalysis() {
  const { state: engineState, dispatch } = useEngineContext()
  const { annotateMove } = useGameContext()
  const { requestId, queue, cancelRequested } = engineState.batch

  const annotateMoveRef = useRef(annotateMove)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    annotateMoveRef.current = annotateMove
  }, [annotateMove])

  // A new request starts a run; clearing or resetting the batch (requestId
  // back to 0 or replaced) aborts the previous one.
  useEffect(() => {
    if (requestId === 0 || queue.length === 0) return

    const controller = new AbortController()
    abortRef.current = controller

    const items = [...queue].sort((a, b) => a.moveIndex - b.moveIndex)
    const byMoveIndex = new Map(items.map((item) => [item.moveIndex, item]))
    const results = new Map<number, SearchResult>()
    let completed = 0

    // Move N is judged by the positions before (N-1) and after (N) it.
    const annotate = (moveIndex: number) => {
      const item = byMoveIndex.get(moveIndex)
      const after = results.get(moveIndex)
      const before = results.get(moveIndex - 1)
      if (!item || moveIndex === 0 || !after || !before) return

      annotateMoveRef.current(
        moveIndex,
        buildMoveAnalysis({
          fenBefore: item.fenBefore,
          fenAfter: item.fen,
          linesBefore: before.lines,
          scoreAfter: after.scores[1],
        }),
        item.fen
      )
    }

    const onPosition = (item: BatchAnalysisItem, result: SearchResult) => {
      results.set(item.moveIndex, result)
      analysisCache.set(item.fen, GAME_ENGINE_OPTIONS.multiPv, {
        depth: result.depth,
        lines: result.lines,
        complete: false,
      })
      annotate(item.moveIndex)
      annotate(item.moveIndex + 1)
      completed += 1
      dispatch({
        type: "ENGINE_BATCH_PROGRESS",
        completed,
        currentMoveIndex: item.moveIndex,
      })
    }

    analyzeGamePositions({
      items,
      concurrency: getGameAnalysisConcurrency(
        typeof navigator === "undefined"
          ? undefined
          : navigator.hardwareConcurrency
      ),
      limits: GAME_SEARCH,
      startEngine: startGameEngine,
      signal: controller.signal,
      onPosition,
    })
      .then(() => {
        if (abortRef.current !== controller) return
        dispatch({
          type: controller.signal.aborted
            ? "ENGINE_BATCH_CANCELLED"
            : "ENGINE_BATCH_DONE",
        })
      })
      .catch((error: unknown) => {
        if (abortRef.current !== controller) return
        if (controller.signal.aborted) {
          dispatch({ type: "ENGINE_BATCH_CANCELLED" })
          return
        }
        console.error("Game analysis failed:", error)
        dispatch({
          type: "ENGINE_BATCH_ERROR",
          error:
            error instanceof EngineFailure && error.reason === "load"
              ? "errors.engineLoadFailed"
              : "errors.engineCrashed",
        })
      })
      .finally(() => {
        if (abortRef.current === controller) abortRef.current = null
      })

    return () => {
      controller.abort()
      if (abortRef.current === controller) abortRef.current = null
    }
  }, [requestId, queue, dispatch])

  useEffect(() => {
    if (!cancelRequested) return
    if (abortRef.current) {
      // The run resolves after its searches stop and reports the cancel.
      abortRef.current.abort()
    } else {
      dispatch({ type: "ENGINE_BATCH_CANCELLED" })
    }
  }, [cancelRequested, dispatch])
}
