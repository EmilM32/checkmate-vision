"use client"

import { useLayoutEffect, useMemo, useRef } from "react"
import { Chess } from "chess.js"
import { Button } from "@workspace/ui/components/button"

import { useEngine } from "@/hooks/use-engine"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { useUI } from "@/hooks/use-ui"
import type { EngineScore } from "@/context/engine-context"
import { isDrawnByRepetition } from "@/lib/chess/game-line"
import { getTerminalScore } from "@/lib/chess/move-analysis"
import { formatSignedEval } from "@/lib/engine/eval"
import { PV_LINE_COLORS, PV_LINE_LABEL_KEYS } from "@/lib/chess/pv-line-colors"

function uciToSan(fen: string, uciMoves: string[]): string[] {
  const chess = new Chess(fen)
  const san: string[] = []
  for (const uci of uciMoves) {
    try {
      const from = uci.slice(0, 2)
      const to = uci.slice(2, 4)
      const promotion = uci.length > 4 ? uci[4] : undefined
      const move = chess.move({ from, to, promotion })
      san.push(move.san)
    } catch {
      break
    }
  }
  return san
}

function scoreColorClass(score: EngineScore | null): string {
  if (!score) return "text-muted-foreground"
  if (score.type === "mate") {
    return score.value > 0
      ? "text-emerald-700 dark:text-emerald-400"
      : "text-red-700 dark:text-red-400"
  }
  if (score.value > 50) return "text-emerald-700 dark:text-emerald-400"
  if (score.value < -50) return "text-red-700 dark:text-red-400"
  return "text-muted-foreground"
}

export function PVLines() {
  const { t } = useI18n()
  const { state } = useGame()
  const isDrawn = useMemo(() => isDrawnByRepetition(state), [state])
  const panelRef = useRef<HTMLDivElement>(null)

  return (
    <div
      ref={panelRef}
      role="group"
      aria-label={t("analysis.engineLines")}
      tabIndex={-1}
      className="flex flex-col gap-1.5 rounded-md ring-offset-4 ring-offset-card outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {/* The engine knows one position, not the game, so its lines stay. */}
      {isDrawn ? (
        <p className="rounded-md bg-muted/50 px-3 py-2 text-sm font-medium text-foreground/80">
          {t("analysis.repetition")}
        </p>
      ) : null}
      <EngineLines
        onRetryGone={() => panelRef.current?.focus({ preventScroll: true })}
      />
    </div>
  )
}

function EngineError({
  message,
  onRetry,
  onRetryGone,
}: {
  message: string
  onRetry: () => void
  onRetryGone: () => void
}) {
  const { t } = useI18n()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const onRetryGoneRef = useRef(onRetryGone)
  useLayoutEffect(() => {
    onRetryGoneRef.current = onRetryGone
  })

  // The button goes away once the engine is back. This cleanup runs while it
  // is still in the document, so the focus moves instead of falling to body.
  useLayoutEffect(() => {
    const button = buttonRef.current
    return () => {
      if (button && button === document.activeElement) onRetryGoneRef.current()
    }
  }, [])

  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm text-destructive"
    >
      <span>{message}</span>
      <Button
        ref={buttonRef}
        size="sm"
        variant="outline"
        className="h-11 shrink-0"
        onClick={onRetry}
      >
        {t("common.retry")}
      </Button>
    </div>
  )
}

function EngineLines({ onRetryGone }: { onRetryGone: () => void }) {
  const { t } = useI18n()
  const { state: engineState, retryEngine } = useEngine()
  const { state: gameState } = useGame()
  const { state: uiState } = useUI()
  const analysisVisible = !uiState.guessMode || engineState.guessRevealed

  const linesWithSan = useMemo(() => {
    return engineState.pvLines.map((line) => ({
      ...line,
      san: uciToSan(gameState.fen, line.pv),
    }))
  }, [engineState.pvLines, gameState.fen])
  const terminalScore = useMemo(
    () => getTerminalScore(gameState.fen),
    [gameState.fen]
  )

  if (!uiState.engineEnabled) {
    return (
      <div className="rounded-md bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
        {t("analysis.engineOff")}
      </div>
    )
  }

  if (engineState.error) {
    return (
      <EngineError
        message={t(engineState.error)}
        onRetry={retryEngine}
        onRetryGone={onRetryGone}
      />
    )
  }

  // No engine lines exist for a finished game; say why instead.
  if (terminalScore) {
    return (
      <div className="rounded-md bg-muted/50 px-3 py-2 text-sm font-medium text-foreground/80">
        {terminalScore.type === "mate"
          ? t("analysis.checkmate")
          : t("analysis.stalemate")}
      </div>
    )
  }

  if (!analysisVisible) {
    return (
      <div className="rounded-md bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
        {t("analysis.guessLinesHidden")}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <p className="text-xs font-medium text-muted-foreground">
          {t("analysis.engineLines")}
        </p>
        {engineState.depth > 0 && (
          <p className="text-xs text-muted-foreground tabular-nums">
            d{engineState.depth}
            {engineState.nps > 0 &&
              ` · ${(engineState.nps / 1000).toFixed(0)}kn/s`}
          </p>
        )}
      </div>
      {linesWithSan.length === 0 ? (
        <div className="rounded-md bg-muted/50 px-3 py-1.5 text-sm text-muted-foreground">
          {engineState.isAnalyzing
            ? t("evalBar.calculating")
            : t("analysis.noAnalysis")}
        </div>
      ) : (
        linesWithSan.map((line) => (
          <div
            key={line.id}
            className="flex items-baseline gap-2 rounded-md bg-muted/50 px-3 py-1.5 font-mono text-sm"
            title={t(PV_LINE_LABEL_KEYS[line.id])}
          >
            {/* Matches the colour of this line's arrow on the board. */}
            <span
              aria-label={t(PV_LINE_LABEL_KEYS[line.id])}
              role="img"
              data-testid="pv-line-color"
              className="h-3 w-1 shrink-0 self-center rounded-full"
              style={{ backgroundColor: PV_LINE_COLORS[line.id] }}
            />
            <span
              data-testid="pv-score"
              className={`shrink-0 font-bold ${scoreColorClass(line.score)}`}
            >
              {formatSignedEval(line.score)}
            </span>
            <span className="truncate text-foreground/80">
              {line.san.join(" ") || "…"}
            </span>
          </div>
        ))
      )}
    </div>
  )
}
