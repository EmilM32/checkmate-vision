"use client"

import { useCallback } from "react"

import { useEngineContext } from "@/context/engine-context"
import { useGameContext } from "@/context/game-context"
import { parsePgn } from "@/lib/chess/fen-pgn"
import { SAMPLE_GAME_PGN } from "@/lib/chess/sample-game"

// Shared by the start card button and the `?sample=1` link.
export function useLoadSampleGame() {
  const { loadPgnGame } = useGameContext()
  const { dispatch } = useEngineContext()

  return useCallback(() => {
    const parsed = parsePgn(SAMPLE_GAME_PGN)
    if (!parsed.ok) return
    if (!loadPgnGame(parsed.data)) return
    dispatch({ type: "ENGINE_BATCH_CLEAR" })
  }, [loadPgnGame, dispatch])
}
