"use client"

import { useRef } from "react"
import { Button } from "@workspace/ui/components/button"

import { TrainingLineName } from "@/components/analysis/training-line"
import { LoadError } from "@/components/layout/load-error"
import { useTraining, type TrainingFeedback } from "@/context/training-context"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { useOpeningBook } from "@/hooks/use-opening-book"

const BUTTON = "h-9 px-3 touch-or-narrow:h-11"

function getMessageKey({ kind, engine }: TrainingFeedback): string {
  return engine === "good" ? "training.good" : `training.${kind}`
}

/** What to do now in a training, and what was wrong with the last try. */
export function TrainingCard() {
  const { t } = useI18n()
  const { state, goToEnd } = useGame()
  const { training, status, canContinue, restart, goOn, showAnswer, stop } =
    useTraining()
  const { failed, retry } = useOpeningBook(true)
  const areaRef = useRef<HTMLElement>(null)
  if (!training) return null

  const { moves, opening, free, color, missed, feedback } = training
  const finished = status === "done" || status === "end"
  // The buttons change with the position, so keep the focus in this place.
  const keepFocus = () => areaRef.current?.focus({ preventScroll: true })

  return (
    <section
      ref={areaRef}
      tabIndex={-1}
      aria-label={t("training.title")}
      data-testid="training-card"
      data-status={status}
      className="space-y-3 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring"
    >
      <TrainingLineName opening={opening} />
      <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground tabular-nums">
        <span>
          {free && state.history.length >= moves.length
            ? t("training.free")
            : t("training.moves", {
                played: Math.min(state.history.length, moves.length),
                total: moves.length,
              })}
        </span>
        <span>{t("training.missed", { count: missed.length })}</span>
      </p>
      {failed ? (
        <LoadError
          message={t("training.loadFailed")}
          onRetry={() => {
            keepFocus()
            retry()
          }}
        />
      ) : (
        // One height for one and for three rows, so the buttons stay.
        <div role="status" className="min-h-15 text-sm">
          <p>
            {feedback
              ? t(getMessageKey(feedback), {
                  move: feedback.tried,
                  answer: feedback.answer.san,
                })
              : t(`training.${status}`)}
          </p>
          {feedback?.engine === "checking" ? (
            <p className="text-xs text-muted-foreground">
              {t("training.checking")}
            </p>
          ) : null}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {status === "away" ? (
          <Button
            type="button"
            className={BUTTON}
            onClick={() => {
              keepFocus()
              goToEnd()
            }}
          >
            {t("training.back")}
          </Button>
        ) : null}
        {canContinue ? (
          <Button
            type="button"
            className={BUTTON}
            onClick={() => {
              keepFocus()
              goOn()
            }}
          >
            {t("training.goOn")}
          </Button>
        ) : null}
        {finished ? (
          <>
            <Button
              type="button"
              variant="outline"
              className={BUTTON}
              onClick={() => {
                keepFocus()
                restart()
              }}
            >
              {t("training.again")}
            </Button>
            <Button
              type="button"
              variant="outline"
              className={BUTTON}
              onClick={() => {
                keepFocus()
                restart(color === "w" ? "b" : "w")
              }}
            >
              {t(
                color === "w"
                  ? "training.switchToBlack"
                  : "training.switchToWhite"
              )}
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="outline"
            className={BUTTON}
            // Stays focusable while the opponent moves.
            aria-disabled={status !== "yours" || undefined}
            onClick={showAnswer}
          >
            {t("training.showAnswer")}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          className={BUTTON}
          onClick={() => stop()}
        >
          {t("training.stop")}
        </Button>
      </div>
    </section>
  )
}
