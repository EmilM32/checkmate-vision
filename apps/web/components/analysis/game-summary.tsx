"use client"

import { useMemo } from "react"

import { useEngine } from "@/hooks/use-engine"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { useUI } from "@/hooks/use-ui"
import { getPluralForm } from "@/i18n/plural"
import {
  CLASSIFICATION_LABEL_KEYS,
  CLASSIFICATION_SYMBOLS,
  CLASSIFICATION_TEXT_COLORS,
  type MoveClassification,
} from "@/lib/chess/classification"
import { getGameSummary } from "@/lib/chess/game-summary"
import { findKeyMove } from "@/lib/chess/key-moments"
import { getMoveNumbering } from "@/lib/chess/move-numbering"

// Classes worth counting; "best" and "good" make up the rest.
const COUNTED: MoveClassification[] = [
  "brilliant",
  "great",
  "inaccuracy",
  "mistake",
  "blunder",
]

/** Accuracy and notable moves per player once the whole game is analysed. */
export function GameSummary() {
  const { locale, t } = useI18n()
  const { state, goToMove } = useGame()
  const { state: engineState } = useEngine()
  const { state: uiState } = useUI()
  // Accuracy and move counts would give the answers away in guess mode.
  const analysisVisible = !uiState.guessMode || engineState.guessRevealed

  const summary = useMemo(
    () => getGameSummary(state.history, getMoveNumbering(state.initialFen)),
    [state.history, state.initialFen]
  )

  if (!summary || !analysisVisible) return null

  return (
    <div
      role="group"
      className="grid grid-cols-2 gap-2"
      data-testid="game-summary"
      aria-label={t("summary.title")}
    >
      {(["white", "black"] as const).map((side) => {
        const name =
          state.meta[side] ??
          (side === "white" ? t("common.white") : t("common.black"))
        const { accuracy, counts } = summary[side]

        return (
          <div
            key={side}
            className="rounded-lg border border-border/50 px-2 py-2 sm:px-3"
          >
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                className={`size-2.5 shrink-0 rounded-full border border-foreground/30 ${
                  side === "white" ? "bg-white" : "bg-neutral-900"
                }`}
              />
              <span className="truncate">{name}</span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span
                className="font-mono text-lg font-semibold"
                data-testid={`accuracy-${side}`}
              >
                {accuracy.toFixed(1)}
              </span>
              <span className="text-xs text-muted-foreground">
                {t("summary.accuracy")}
              </span>
            </div>
            <div className="-mx-1 mt-1 flex flex-wrap gap-x-1">
              {COUNTED.filter((kind) => counts[kind] > 0).map((kind) => (
                // Each click jumps to the next such move of this player.
                <button
                  key={kind}
                  type="button"
                  className="inline-flex min-h-6 min-w-6 cursor-pointer items-center gap-1 rounded px-1 text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring touch-or-narrow:min-h-11 touch-or-narrow:min-w-11"
                  title={t("summary.jumpTo", {
                    label: t(CLASSIFICATION_LABEL_KEYS[kind]),
                  })}
                  onClick={() => {
                    const ply = findKeyMove(
                      state.history,
                      getMoveNumbering(state.initialFen),
                      state.variationIndex === null
                        ? state.currentMoveIndex
                        : 0,
                      1,
                      { classes: [kind], side }
                    )
                    if (ply !== null) goToMove(ply)
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="font-mono font-bold"
                    style={{ color: CLASSIFICATION_TEXT_COLORS[kind] }}
                  >
                    {CLASSIFICATION_SYMBOLS[kind]}
                  </span>
                  <span className="font-mono">{counts[kind]}</span>{" "}
                  <span className="text-xs">
                    {t(
                      `summary.counts.${kind}.${getPluralForm(locale, counts[kind])}`
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
