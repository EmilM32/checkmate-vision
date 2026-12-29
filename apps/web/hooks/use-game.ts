"use client"

import { useGameContext } from "@/context"

export function useGame() {
  const {
    state,
    makeMove,
    canRestoreVariation,
    restoreReplacedVariation,
    annotateMove,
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
  } = useGameContext()

  return {
    state,
    makeMove,
    canRestoreVariation,
    restoreReplacedVariation,
    annotateMove,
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
  }
}
