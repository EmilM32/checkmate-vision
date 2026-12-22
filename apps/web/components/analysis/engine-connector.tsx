"use client"

import { useEffect } from "react"
import { useEngineWorker } from "@/hooks/use-engine-worker"
import { useGameAnalysis } from "@/hooks/use-game-analysis"
import { useEngineContext } from "@/context/engine-context"
import { useUIContext } from "@/context/ui-context"
import { prefetchEngine } from "@/lib/engine/prefetch-engine"

export function EngineConnector() {
  const { start, stop } = useEngineWorker()
  useGameAnalysis()
  const { state: uiState } = useUIContext()
  const { state: engineState } = useEngineContext()

  useEffect(() => prefetchEngine(), [])

  useEffect(() => {
    if (uiState.engineEnabled) {
      start()
    } else {
      stop()
    }
  }, [uiState.engineEnabled, start, stop])

  useEffect(() => {
    if (!engineState.retryRequested || !uiState.engineEnabled) return
    stop()
    start()
  }, [engineState.retryRequested, uiState.engineEnabled, start, stop])

  useEffect(() => {
    return () => stop()
  }, [stop])

  return null
}
