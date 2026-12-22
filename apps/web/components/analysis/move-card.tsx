"use client"

import { useId, useMemo } from "react"
import { GitBranch } from "lucide-react"
import { Button } from "@workspace/ui/components/button"

import { getCurrentLine } from "@/context/game-context"
import { useEngine } from "@/hooks/use-engine"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { useUI } from "@/hooks/use-ui"
import {
  CLASSIFICATION_LABEL_KEYS,
  CLASSIFICATION_SYMBOLS,
  CLASSIFICATION_TEXT_COLORS,
} from "@/lib/chess/classification"
import { formatPlyLabel, getMoveNumbering } from "@/lib/chess/move-numbering"
import { getMoveReview } from "@/lib/chess/move-review"
import { getMoveSentence } from "@/lib/chess/move-sentence"
import { formatSignedEval } from "@/lib/engine/eval"

/**
 * Game review of the move on the board: its class, one sentence on what it
 * cost and what was better, the evaluation before and after, and the
 * engine's choice, which can be played out as a variation.
 */
export function MoveCard() {
  const { t } = useI18n()
  const titleId = useId()
  const { state, startVariation } = useGame()
  const { state: engineState } = useEngine()
  const { state: uiState } = useUI()
  const analysisVisible = !uiState.guessMode || engineState.guessRevealed

  const onMainLine = state.variationIndex === null
  // The shown line: the game's moves, or the variation being explored.
  const line = useMemo(() => getCurrentLine(state), [state])
  const review = useMemo(
    () => getMoveReview(line, line.length, state.initialFen),
    [line, state.initialFen]
  )

  // A move of your own in a variation is judged by the live engine.
  if (!review && !onMainLine && line.length > 0 && !uiState.engineEnabled) {
    return (
      <p className="rounded-lg border border-dashed border-border/70 px-3 py-2 text-sm text-muted-foreground">
        {t("moveCard.enableEngine")}
      </p>
    )
  }

  if (!review || !analysisVisible) return null

  const color = CLASSIFICATION_TEXT_COLORS[review.classification]
  const label = `${formatPlyLabel(
    review.ply,
    getMoveNumbering(state.initialFen)
  )} ${review.san}`

  return (
    <section
      className="space-y-1.5 rounded-lg border border-border/50 p-3 text-sm"
      aria-labelledby={titleId}
      data-testid="move-card"
    >
      <h2 id={titleId} className="text-xs text-muted-foreground">
        {t("moveCard.title")}
      </h2>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-mono font-semibold">
          {label}
          <span className="ml-0.5" style={{ color }}>
            {CLASSIFICATION_SYMBOLS[review.classification]}
          </span>
        </span>
        <span className="font-medium" style={{ color }}>
          {t(CLASSIFICATION_LABEL_KEYS[review.classification])}
        </span>
      </div>

      <p data-testid="move-sentence">{getMoveSentence(review, t)}</p>

      <p className="text-xs text-muted-foreground">
        {t("moveCard.eval", {
          before: formatSignedEval(review.scoreBefore),
          after: formatSignedEval(review.scoreAfter),
        })}
      </p>

      {review.best && onMainLine ? (
        <Button
          variant="outline"
          className="h-9 gap-1.5 px-3 focus-visible:ring-foreground/80 touch-or-narrow:h-11"
          onClick={() => startVariation(review.ply - 1, review.best!.uci)}
        >
          <GitBranch className="size-3.5" />
          {t("moveCard.showBest", { move: review.best.san })}
        </Button>
      ) : null}
    </section>
  )
}
