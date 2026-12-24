"use client"

import { useEngine } from "@/hooks/use-engine"
import { useUI } from "@/hooks/use-ui"

export function usePracticeMode() {
  const { state: uiState, dispatch } = useUI()
  const { concealAnalysis } = useEngine()
  const practice = uiState.guessMode

  function setPractice(next: boolean) {
    if (next === practice) return
    // Practice always starts with the answers hidden.
    if (next) concealAnalysis()
    dispatch({ type: "UI_TOGGLE_GUESS_MODE" })
  }

  return { practice, setPractice }
}
