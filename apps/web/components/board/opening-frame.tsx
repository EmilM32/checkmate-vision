"use client"

import { memo, useCallback, useMemo, useRef, useState } from "react"
import { Button } from "@workspace/ui/components/button"

import { LoadError } from "@/components/layout/load-error"
import { getCurrentLine } from "@/context/game-context"
import { useEngine } from "@/hooks/use-engine"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { useOpeningBook } from "@/hooks/use-opening-book"
import { useUI } from "@/hooks/use-ui"
import {
  FRAME_WIDTH,
  LABEL_SIZE,
  layoutFrame,
  type FrameTile,
} from "@/lib/chess/opening-frame"
import { findOpeningLine } from "@/lib/chess/opening-line"

const NO_MOVES: never[] = []

// Memoized: the engine renders the frame many times for one position.
const Tiles = memo(function Tiles({ tiles }: { tiles: FrameTile[] }) {
  return tiles.map(({ key, label, rest, points, text }) => (
    <g key={key} data-testid="opening-tile" data-move={key}>
      <path
        d={`M${points.map((point) => point.map((n) => n.toFixed(1)).join(" ")).join("L")}Z`}
        strokeWidth={2}
        strokeLinejoin="round"
        className={
          rest
            ? "fill-background stroke-muted-foreground"
            : "fill-(--frame-tile) stroke-(--frame-tile)"
        }
        strokeDasharray={rest ? "4 3" : undefined}
      />
      {text ? (
        <text
          transform={`translate(${text.x.toFixed(1)} ${text.y.toFixed(1)}) rotate(${text.rotate})`}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={LABEL_SIZE}
          className="fill-foreground font-mono font-medium"
        >
          {label}
        </text>
      ) : null}
    </g>
  ))
})

/**
 * The known moves from the shown position, on a strip around the board. It is
 * outside the board panel, so the downloaded picture leaves it out.
 */
export function OpeningFrame() {
  const { t } = useI18n()
  const { state, goToMove, goToVariationMove } = useGame()
  const { state: engineState } = useEngine()
  const { state: uiState } = useUI()
  const { book, failed, retry } = useOpeningBook(true)
  const areaRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  const measure = useCallback((node: SVGSVGElement | null) => {
    if (!node) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect
      setSize({ width, height })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const covered = uiState.guessMode && !engineState.guessRevealed
  const position = useMemo(
    () => (book ? book.find(state.fen) : null),
    [book, state.fen]
  )
  const moves = covered ? NO_MOVES : (position?.moves ?? NO_MOVES)
  const tiles = useMemo(
    () => layoutFrame(moves, size.width, size.height),
    [moves, size]
  )

  // Only asked for outside the known lines.
  const lastKnown = useMemo(
    () =>
      book && !position
        ? findOpeningLine(book, [
            state.initialFen,
            ...getCurrentLine(state).map(({ fen }) => fen),
          ]).lastKnown
        : null,
    [book, position, state]
  )

  // The button goes away on a click, so keep the focus in this place.
  const keepFocus = () => areaRef.current?.focus({ preventScroll: true })

  function backToKnown(index: number) {
    const branch = state.variation?.branchIndex ?? 0
    keepFocus()
    if (state.variationIndex !== null && index > branch) {
      goToVariationMove(index - branch)
    } else {
      goToMove(index)
    }
  }

  const message = covered
    ? t("opening.covered")
    : !book
      ? null
      : !position
        ? t("opening.outside")
        : moves.length === 0
          ? t("opening.lineEnd")
          : null
  const shownTiles = tiles.filter(({ rest }) => !rest)
  const rest = moves.length - shownTiles.length

  return (
    <div
      ref={areaRef}
      role="group"
      aria-label={t("opening.continuations")}
      tabIndex={-1}
      data-testid="opening-frame"
      className="pointer-events-none absolute inset-0 hidden rounded-md outline-none [--frame-tile:color-mix(in_srgb,var(--foreground)_10%,var(--background))] focus-visible:ring-3 focus-visible:ring-ring lg:block"
    >
      <svg
        ref={measure}
        className="absolute inset-0 size-full"
        role={tiles.length > 0 ? "img" : undefined}
        aria-hidden={tiles.length > 0 ? undefined : true}
        aria-label={
          tiles.length > 0
            ? [
                shownTiles.map(({ label }) => label).join(", "),
                rest > 0 ? t("opening.rest", { count: rest }) : "",
              ]
                .filter(Boolean)
                .join(". ")
            : undefined
        }
      >
        {tiles.length > 0 ? (
          <Tiles tiles={tiles} />
        ) : size.width > FRAME_WIDTH ? (
          <rect
            x={FRAME_WIDTH / 2}
            y={FRAME_WIDTH / 2}
            width={size.width - FRAME_WIDTH}
            height={size.height - FRAME_WIDTH}
            fill="none"
            strokeWidth={FRAME_WIDTH - 2}
            className="stroke-muted"
          />
        ) : null}
      </svg>
      {message || failed ? (
        <div className="absolute inset-x-0 top-0 z-10 flex h-[34px] items-center justify-center gap-2 text-sm">
          {failed && !covered ? (
            <div className="pointer-events-auto rounded-lg bg-background py-1 shadow-md ring-1 ring-foreground/10">
              <LoadError
                message={t("opening.frameFailed")}
                onRetry={() => {
                  keepFocus()
                  retry()
                }}
              />
            </div>
          ) : (
            <>
              <span className="text-foreground">{message}</span>
              {lastKnown !== null && !covered ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="pointer-events-auto h-[26px] px-2.5 dark:bg-background pointer-coarse:h-11"
                  onClick={() => backToKnown(lastKnown)}
                >
                  {t("opening.backToKnown")}
                </Button>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
