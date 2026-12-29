"use client"

import { useId, useMemo, useRef, useState } from "react"
import { Button } from "@workspace/ui/components/button"

import { TrainingLineName } from "@/components/analysis/training-line"
import { LoadError } from "@/components/layout/load-error"
import { OpeningSearchDialog } from "@/components/layout/opening-search"
import { getCurrentLine } from "@/context/game-context"
import { useTraining } from "@/context/training-context"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { useOpeningBook } from "@/hooks/use-opening-book"
import { startsFromSetup } from "@/lib/chess/game-line"
import { formatLine } from "@/lib/chess/move-numbering"
import { findOpeningLine } from "@/lib/chess/opening-line"
import type { NamedOpening, Opening } from "@/lib/chess/openings"
import { toUciLine } from "@/lib/chess/uci"

const COLORS = [
  { color: "w", label: "training.white" },
  { color: "b", label: "training.black" },
] as const

type Line = { moves: { san: string }[]; opening: Opening | null }

/** Chooses the line and the side for a training. */
export function TrainingSetup() {
  const { t } = useI18n()
  const { state } = useGame()
  const { start } = useTraining()
  const { book, failed, retry } = useOpeningBook(true)
  const [chosen, setChosen] = useState<NamedOpening | null>(null)
  const [color, setColor] = useState<"w" | "b">("w")
  const [searchOpen, setSearchOpen] = useState(false)
  const chooseRef = useRef<HTMLButtonElement>(null)
  const areaRef = useRef<HTMLElement>(null)
  const titleId = useId()
  const colorId = useId()

  // The moves on the board, up to the last known position.
  const onBoard = useMemo<Line | null>(() => {
    if (!book || startsFromSetup(state)) return null
    const moves = getCurrentLine(state)
    const { lastKnown, opening } = findOpeningLine(book, [
      state.initialFen,
      ...moves.map(({ fen }) => fen),
    ])
    return lastKnown ? { moves: moves.slice(0, lastKnown), opening } : null
  }, [book, state])
  const line: Line | null = chosen
    ? { moves: chosen.moves, opening: { eco: chosen.eco, name: chosen.name } }
    : onBoard

  return (
    <section
      ref={areaRef}
      tabIndex={-1}
      aria-labelledby={titleId}
      data-testid="training-setup"
      className="space-y-3 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring"
    >
      <div className="space-y-1">
        <h2 id={titleId} className="text-sm font-semibold">
          {t("training.title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("training.intro")}</p>
      </div>
      {failed ? (
        <LoadError
          message={t("training.loadFailed")}
          onRetry={() => {
            areaRef.current?.focus({ preventScroll: true })
            retry()
          }}
        />
      ) : line ? (
        <div className="space-y-1 rounded-lg border border-border/50 p-3">
          <p className="text-xs text-muted-foreground">
            {t(chosen ? "training.chosen" : "training.fromBoard")}
          </p>
          <TrainingLineName opening={line.opening} />
          <p className="line-clamp-3 font-mono text-xs text-muted-foreground">
            {formatLine(line.moves)}
          </p>
        </div>
      ) : (
        <p className="text-sm">
          {t(book ? "training.noLine" : "training.loading")}
        </p>
      )}
      <Button
        ref={chooseRef}
        type="button"
        variant="outline"
        className="h-10 w-full touch-or-narrow:h-11"
        onClick={() => setSearchOpen(true)}
      >
        {t("training.choose")}
      </Button>
      <OpeningSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        returnFocusRef={chooseRef}
        onPick={setChosen}
      />
      <div
        role="group"
        aria-labelledby={colorId}
        className="flex items-center gap-2"
      >
        <span id={colorId} className="flex-1 text-sm">
          {t("training.color")}
        </span>
        {COLORS.map((option) => (
          <Button
            key={option.color}
            type="button"
            variant={color === option.color ? "secondary" : "ghost"}
            aria-pressed={color === option.color}
            className="h-9 px-3 touch-or-narrow:h-11"
            onClick={() => setColor(option.color)}
          >
            {t(option.label)}
          </Button>
        ))}
      </div>
      <Button
        type="button"
        className="h-10 w-full touch-or-narrow:h-11"
        disabled={!book || !line}
        onClick={() => {
          if (!line) return
          start({ moves: toUciLine(line.moves), opening: line.opening }, color)
        }}
      >
        {t("training.start")}
      </Button>
    </section>
  )
}
