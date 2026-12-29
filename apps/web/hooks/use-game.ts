"use client"

import { useGameContext } from "@/context"

export function useGame() {
  const {
    state,
    makeMove,
    playLine,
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
    playLine,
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
