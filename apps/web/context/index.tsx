"use client"

import { useEffect, useRef, type ReactNode } from "react"
import { MotionConfig } from "framer-motion"

import { EngineConnector } from "@/components/analysis/engine-connector"
import { EngineProvider, useEngineContext } from "@/context/engine-context"
import { GameProvider, useGameContext } from "@/context/game-context"
import { TrainingProvider, useTraining } from "@/context/training-context"
import { UIProvider, useUIContext } from "@/context/ui-context"
import { useLoadSampleGame } from "@/hooks/use-load-sample-game"
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion"
import { isEmptyBoard } from "@/lib/chess/game-line"
import { isSampleGameRequested } from "@/lib/chess/sample-game"
import {
  clearPersistedSession,
  readPersistedSession,
  selectPersistableEngineState,
  writePersistedSession,
} from "@/lib/persistence/session-storage"

const AUTOSAVE_DELAY_MS = 350

function SessionPersistenceBridge() {
  const { state: gameState, restoreState } = useGameContext()
  const { state: engineState, dispatch: engineDispatch } = useEngineContext()
  const { state: uiState, dispatch: uiDispatch } = useUIContext()

  const { training } = useTraining()
  // A training is not saved. A reload brings back the game from before it.
  const saved = training?.saved ?? null

  const loadSampleGame = useLoadSampleGame()

  const hasHydratedRef = useRef(false)

  useEffect(() => {
    if (hasHydratedRef.current) return

    hasHydratedRef.current = true
    // Read here, not while rendering: the server does not know what is saved.
    const sampleRequested = isSampleGameRequested(window.location.search)
    const persistedSession = readPersistedSession()
    if (!persistedSession) {
      if (sampleRequested) loadSampleGame()
      return
    }

    const restored = restoreState(persistedSession.game)
    if (!restored) {
      clearPersistedSession()
      return
    }

    uiDispatch({ type: "UI_RESTORE_STATE", payload: persistedSession.ui })
    engineDispatch({
      type: "ENGINE_RESTORE_STATE",
      payload: persistedSession.engine,
    })

    // A saved game wins over the link. A saved empty board is not a game:
    // the autosave writes one on every visit.
    if (sampleRequested && isEmptyBoard(persistedSession.game)) {
      loadSampleGame()
    }
  }, [restoreState, uiDispatch, engineDispatch, loadSampleGame])

  // Depend on the persisted engine fields only: live engine output changes
  // several times a second and would keep postponing the debounced save.
  const { guessRevealed } = selectPersistableEngineState(engineState)

  useEffect(() => {
    if (!hasHydratedRef.current) return

    const timeoutId = window.setTimeout(() => {
      writePersistedSession({
        game: saved?.game ?? gameState,
        ui: saved
          ? {
              ...uiState,
              boardFlipped: saved.boardFlipped,
              guessMode: saved.guessMode,
            }
          : uiState,
        engine: { guessRevealed },
      })
    }, AUTOSAVE_DELAY_MS)

    return () => window.clearTimeout(timeoutId)
  }, [gameState, uiState, guessRevealed, saved])

  return null
}

function ReducedMotion({ children }: { children: ReactNode }) {
  const reduce = usePrefersReducedMotion()
  return (
    <MotionConfig reducedMotion={reduce ? "always" : "user"}>
      {children}
    </MotionConfig>
  )
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ReducedMotion>
      <GameProvider>
        <EngineProvider>
          <UIProvider>
            <TrainingProvider>
              <SessionPersistenceBridge />
              <EngineConnector />
              {children}
            </TrainingProvider>
          </UIProvider>
        </EngineProvider>
      </GameProvider>
    </ReducedMotion>
  )
}

export { useEngineContext } from "@/context/engine-context"
export { useGameContext } from "@/context/game-context"
export { useUIContext } from "@/context/ui-context"
