import { useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ChevronDown, ChevronUp, Cpu, Eye, EyeOff, Play } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Card, CardContent, CardHeader } from "@workspace/ui/components/card"

import { FENInput } from "@/components/inputs/fen-input"
import { PGNInput } from "@/components/inputs/pgn-input"
import { GameSummary } from "@/components/analysis/game-summary"
import { MoveCard } from "@/components/analysis/move-card"
import { MovesSection } from "@/components/analysis/moves-section"
import { PVLines } from "@/components/analysis/pv-lines"
import { TrainingCard } from "@/components/analysis/training-card"
import { TrainingSetup } from "@/components/analysis/training-setup"
import { useTraining } from "@/context/training-context"
import { useEngine } from "@/hooks/use-engine"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { useReturnFocus } from "@/hooks/use-return-focus"
import { ModeSwitch } from "@/components/layout/mode-switch"
import { StartCard } from "@/components/layout/start-card"
import { ThemeToggle } from "@/components/layout/theme-toggle"
import { useUI } from "@/hooks/use-ui"
import { isEmptyBoard } from "@/lib/chess/game-line"

export function AnalysisPanel() {
  const { t } = useI18n()
  const { state } = useGame()
  const {
    state: engineState,
    revealAnalysis,
    concealAnalysis,
    requestBatchAnalysis,
    cancelBatchAnalysis,
  } = useEngine()
  const { state: uiState, dispatch } = useUI()
  const { training } = useTraining()
  const panelRef = useRef<HTMLDivElement>(null)
  useReturnFocus(panelRef)
  // A custom FEN with no moves keeps the import section. Empty start uses the
  // start card instead, so a previous toggle does not stick.
  const isEmptyStart = isEmptyBoard(state) && !training
  const [importToggled, setImportToggled] = useState<boolean | null>(null)
  if (isEmptyStart && importToggled !== null) {
    setImportToggled(null)
  }
  // Kept here because a FEN set on the start card replaces that card, and its
  // field, with the import section. Gone as soon as the position changes.
  const [correctedFen, setCorrectedFen] = useState<string | null>(null)
  if (correctedFen !== null && correctedFen !== state.fen) {
    setCorrectedFen(null)
  }
  const fenCorrected = correctedFen === state.fen
  const showImportInputs = importToggled ?? state.history.length === 0

  const batch = engineState.batch
  const noGame = state.history.length === 0
  const running = batch.status === "running"

  function handleAnalyzeBatch() {
    if (noGame || running) return

    const queue = [
      { moveIndex: 0, fen: state.initialFen, fenBefore: state.initialFen },
      ...state.history.map((move, index) => ({
        moveIndex: index + 1,
        fen: move.fen,
        fenBefore:
          index === 0 ? state.initialFen : state.history[index - 1]!.fen,
      })),
    ]

    requestBatchAnalysis(queue)
  }
  const progressPercent =
    batch.total > 0 ? Math.round((batch.completed / batch.total) * 100) : 0
  const analyzeLabel = running
    ? t("analysis.batchRunning", {
        completed: batch.completed,
        total: batch.total,
      })
    : batch.status === "done"
      ? t("analysis.analyzeAgain")
      : t("inputs.analyzeGame")
  const batchMessage =
    batch.status === "done"
      ? t("analysis.batchDone")
      : batch.status === "cancelled"
        ? t("analysis.batchCancelled")
        : batch.status === "error"
          ? t(batch.lastError ?? "analysis.batchError")
          : ""

  return (
    <Card
      ref={panelRef}
      role="region"
      aria-label={t("common.analysis")}
      tabIndex={-1}
      className="flex h-full min-h-0 flex-col overflow-hidden outline-none focus-visible:ring-3 focus-visible:ring-ring"
    >
      {isEmptyStart ? (
        <div className="shrink-0 px-4 lg:hidden">
          <StartCard
            fenCorrected={fenCorrected}
            onFenCorrected={setCorrectedFen}
          />
        </div>
      ) : null}
      <CardHeader className="space-y-2 border-b border-border/50">
        <div className="hidden h-7 items-center justify-between gap-2 lg:flex touch-or-narrow:h-11">
          <h1 className="font-heading text-base font-semibold tracking-tight text-foreground">
            CheckMate Vision
          </h1>
          {/* The larger touch box keeps its icon at the card edge. */}
          <ThemeToggle className="touch-or-narrow:-mr-2" />
        </div>
        <ModeSwitch className="hidden w-full lg:grid" />
        {training ? (
          <TrainingCard />
        ) : (
          <>
            <div className="flex h-8 items-center justify-between gap-2 touch-or-narrow:h-11">
              <Button
                type="button"
                variant={uiState.engineEnabled ? "secondary" : "ghost"}
                size="sm"
                className="h-8 gap-1.5 px-2.5 touch-or-narrow:h-11 touch-or-narrow:min-w-11"
                aria-pressed={uiState.engineEnabled}
                onClick={() => dispatch({ type: "UI_TOGGLE_ENGINE" })}
              >
                <Cpu className="size-3.5" />
                {t("toolbar.engine")}
              </Button>
              {uiState.guessMode ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 px-2.5 touch-or-narrow:h-11 touch-or-narrow:min-w-11"
                  onClick={() =>
                    engineState.guessRevealed
                      ? concealAnalysis()
                      : revealAnalysis()
                  }
                >
                  {engineState.guessRevealed ? (
                    <EyeOff className="size-3.5" />
                  ) : (
                    <Eye className="size-3.5" />
                  )}
                  {engineState.guessRevealed
                    ? t("analysis.hide")
                    : t("common.reveal")}
                </Button>
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground">
              {uiState.guessMode
                ? t("analysis.modePracticeDesc")
                : t("analysis.modeAnalysisDesc")}
            </p>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={batch.status === "done" ? "outline" : "default"}
                  className="h-10 min-w-0 flex-1 touch-or-narrow:h-11"
                  disabled={noGame}
                  aria-disabled={running || undefined}
                  onClick={handleAnalyzeBatch}
                >
                  <Play className="size-4" />
                  <span className="tabular-nums">{analyzeLabel}</span>
                </Button>
                {running ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-10 shrink-0 px-3 touch-or-narrow:h-11 touch-or-narrow:min-w-11"
                    onClick={cancelBatchAnalysis}
                  >
                    {t("analysis.cancelBatch")}
                  </Button>
                ) : null}
              </div>
              {noGame ? (
                <p className="text-xs text-muted-foreground">
                  {t("analysis.loadGameFirst")}
                </p>
              ) : null}
              {running ? (
                <div
                  className="h-1.5 w-full overflow-hidden rounded bg-muted"
                  aria-hidden="true"
                >
                  <div
                    className="h-full bg-primary transition-[width] duration-200 ease-out"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              ) : null}
              <span
                role="status"
                className={
                  batchMessage
                    ? `block text-sm ${batch.status === "error" ? "text-destructive" : "text-muted-foreground"}`
                    : "sr-only"
                }
              >
                {batchMessage}
              </span>
            </div>
          </>
        )}
      </CardHeader>
      {/* On a short screen the content scrolls, so nothing below the card is
          cut off. */}
      <CardContent className="flex min-h-0 flex-1 flex-col gap-0 overflow-x-hidden overflow-y-auto p-0">
        {uiState.guessMode && !training ? (
          <div className="border-b border-border/50 px-4 py-3">
            <TrainingSetup />
          </div>
        ) : null}
        {training ? null : (
          <>
            <div className="space-y-2 border-b border-border/50 px-4 py-2 empty:hidden">
              <GameSummary />
              <MoveCard />
            </div>
            <div
              className="border-b border-border/50 px-4 py-3"
              data-testid="engine-position"
              data-fen={state.fen}
            >
              <PVLines />
            </div>
          </>
        )}
        {isEmptyStart ? (
          <div className="hidden shrink-0 border-b border-border/50 px-4 py-3 lg:block">
            <StartCard
              fenCorrected={fenCorrected}
              onFenCorrected={setCorrectedFen}
            />
          </div>
        ) : null}

        {/* Below lg the move list has its own tab, and from xl it lives in the
            game panel left of the board. */}
        <div className="hidden min-h-57 flex-1 overflow-hidden px-4 py-3 lg:block xl:hidden">
          <MovesSection />
        </div>

        {/* Collapsible import inputs (PGN / FEN). Hidden on an empty start,
            where the start card is the only form. */}
        {isEmptyStart || training ? null : (
          <div className="border-t border-border/50">
            <button
              type="button"
              onClick={() => setImportToggled(!showImportInputs)}
              aria-expanded={showImportInputs}
              className="flex w-full items-center justify-between px-4 py-2 text-sm font-medium text-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset touch-or-narrow:min-h-11"
            >
              <span>{t("inputs.importGame")}</span>
              {showImportInputs ? (
                <ChevronDown className="size-4" />
              ) : (
                <ChevronUp className="size-4" />
              )}
            </button>
            <AnimatePresence initial={false}>
              {showImportInputs ? (
                <motion.div
                  key="import-inputs"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className="overflow-hidden"
                >
                  <div className="space-y-3 px-4 pb-3">
                    <PGNInput />
                    <FENInput
                      corrected={fenCorrected}
                      onCorrected={setCorrectedFen}
                    />
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
