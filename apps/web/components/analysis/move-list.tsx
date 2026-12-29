"use client"

import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useRef,
  type RefObject,
} from "react"

import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { CornerUpLeft, X } from "lucide-react"

import { useEngine } from "@/hooks/use-engine"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { getEndOfKnown, useOpeningLines } from "@/hooks/use-opening-lines"
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion"
import { useUI } from "@/hooks/use-ui"
import type { MoveEntry, Variation } from "@/context/game-context"
import {
  CLASSIFICATION_COLORS,
  CLASSIFICATION_LABEL_KEYS,
  CLASSIFICATION_SYMBOLS,
  CLASSIFICATION_TEXT_COLORS,
} from "@/lib/chess/classification"
import {
  getMoveNumbering,
  getPlyColor,
  getPlyMoveNumber,
} from "@/lib/chess/move-numbering"

type PlyEntry = {
  ply: number
  move: MoveEntry
}

type MoveRow = {
  moveNumber: number
  white?: PlyEntry
  black?: PlyEntry
}

/**
 * The known moves end after `endOfKnown` plies. A move pair is split there, so
 * the marker can stand between its two moves.
 */
function buildMoveRows(
  history: MoveEntry[],
  initialFen: string,
  endOfKnown: number | null
): MoveRow[] {
  const numbering = getMoveNumbering(initialFen)
  const rows: MoveRow[] = []

  history.forEach((move, index) => {
    const ply = index + 1
    const moveNumber = getPlyMoveNumber(ply, numbering)
    let row = rows.at(-1)
    if (!row || row.moveNumber !== moveNumber || index === endOfKnown) {
      row = { moveNumber }
      rows.push(row)
    }
    row[getPlyColor(ply, numbering)] = { ply, move }
  })

  return rows
}

const firstPly = (row: MoveRow) => (row.white ?? row.black)?.ply ?? 0

// `ply` and `move` are separate props on purpose: a move keeps its reference
// until it is analysed, while `PlyEntry` objects are new on every render.
const MoveButton = memo(function MoveButton({
  ply,
  move,
  isActive,
  showClassification,
  activeRef,
  onSelect,
}: {
  ply: number
  move: MoveEntry
  isActive: boolean
  showClassification: boolean
  activeRef: RefObject<HTMLButtonElement | null>
  onSelect: (ply: number) => void
}) {
  const { t } = useI18n()
  const classification = showClassification ? move.classification : null
  const classificationLabel = classification
    ? t(CLASSIFICATION_LABEL_KEYS[classification])
    : null

  return (
    <button
      ref={isActive ? activeRef : undefined}
      onClick={() => onSelect(ply)}
      title={classificationLabel ?? undefined}
      aria-label={
        classificationLabel ? `${move.san}, ${classificationLabel}` : undefined
      }
      aria-current={isActive ? "step" : undefined}
      className={`flex min-h-6 w-full cursor-pointer items-center gap-1 rounded px-1 text-left pointer-coarse:min-h-11 ${
        isActive
          ? "bg-accent text-accent-foreground"
          : "text-foreground hover:bg-muted"
      }`}
    >
      <span
        aria-hidden="true"
        className="size-1.5 shrink-0 rounded-full"
        style={{
          backgroundColor: classification
            ? CLASSIFICATION_COLORS[classification]
            : "transparent",
        }}
      />
      {move.san}
      {classification && CLASSIFICATION_SYMBOLS[classification] ? (
        <span
          aria-hidden="true"
          className="font-bold"
          style={{ color: CLASSIFICATION_TEXT_COLORS[classification] }}
        >
          {CLASSIFICATION_SYMBOLS[classification]}
        </span>
      ) : null}
    </button>
  )
})

// The side line under the main move it replaces, Lichess-style:
// "(10... Nd7 11. Qb3 Qe7)", with buttons to return to the game or drop it.
function VariationLine({
  variation,
  initialFen,
  activeIndex,
  endOfKnown,
  activeRef,
  showClassification,
  onSelect,
  onBack,
  onDelete,
}: {
  variation: Variation
  /** In plies from the start of the game. */
  endOfKnown: number | null
  showClassification: boolean
  initialFen: string
  activeIndex: number | null
  activeRef: RefObject<HTMLButtonElement | null>
  onSelect: (index: number) => void
  onBack: () => void
  onDelete: () => void
}) {
  const { t } = useI18n()
  const numbering = getMoveNumbering(initialFen)

  return (
    <li
      className="col-span-3 my-0.5 flex flex-wrap items-center gap-x-1 gap-y-0.5 rounded-md border-l-2 border-primary/50 bg-muted/40 py-1 pr-1 pl-2"
      aria-label={t("variation.label")}
      data-testid="variation"
    >
      {variation.moves.map((move, i) => {
        const index = i + 1
        const ply = variation.branchIndex + index
        const isWhite = getPlyColor(ply, numbering) === "white"
        const number = getPlyMoveNumber(ply, numbering)
        const prefix = isWhite ? `${number}.` : i === 0 ? `${number}...` : null
        const isActive = activeIndex === index
        return (
          <Fragment key={index}>
            {ply - 1 === endOfKnown ? (
              <span className="border-x border-dashed border-muted-foreground/60 px-1.5 font-sans text-xs text-muted-foreground">
                {t("opening.endOfKnown")}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-0.5">
              {prefix ? (
                <span className="text-muted-foreground">{prefix}</span>
              ) : null}
              <button
                ref={isActive ? activeRef : undefined}
                onClick={() => onSelect(index)}
                aria-label={
                  showClassification && move.classification
                    ? `${move.san}, ${t(CLASSIFICATION_LABEL_KEYS[move.classification])}`
                    : undefined
                }
                aria-current={isActive ? "step" : undefined}
                className={`min-h-6 cursor-pointer rounded px-1 pointer-coarse:min-h-11 pointer-coarse:min-w-11 ${
                  isActive
                    ? "bg-accent text-accent-foreground"
                    : "text-foreground/80 hover:bg-muted"
                }`}
              >
                {move.san}
                {showClassification &&
                move.classification &&
                CLASSIFICATION_SYMBOLS[move.classification] ? (
                  <span
                    className="font-bold"
                    style={{
                      color: CLASSIFICATION_TEXT_COLORS[move.classification],
                    }}
                  >
                    {CLASSIFICATION_SYMBOLS[move.classification]}
                  </span>
                ) : null}
              </button>
            </span>
          </Fragment>
        )
      })}
      <span className="ml-auto inline-flex items-center gap-0.5">
        <button
          onClick={onBack}
          title={t("variation.backToGame")}
          aria-label={t("variation.backToGame")}
          className="inline-flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground pointer-coarse:size-11"
        >
          <CornerUpLeft className="size-3.5" />
        </button>
        <button
          onClick={(event) => {
            // This line goes away with its button. The row above it holds the
            // main move that the variation replaced.
            event.currentTarget
              .closest("li")
              ?.previousElementSibling?.querySelector("button")
              ?.focus({ preventScroll: true })
            onDelete()
          }}
          title={t("variation.delete")}
          aria-label={t("variation.delete")}
          className="inline-flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground pointer-coarse:size-11"
        >
          <X className="size-3.5" />
        </button>
      </span>
    </li>
  )
}

export function MoveList() {
  const { t } = useI18n()
  const { state, goToMove, goToVariationMove, deleteVariation } = useGame()
  const { state: engineState } = useEngine()
  const { state: uiState } = useUI()
  const analysisVisible = !uiState.guessMode || engineState.guessRevealed
  const activeRef = useRef<HTMLButtonElement>(null)
  const reduceMotion = usePrefersReducedMotion()
  const handleSelect = useCallback(
    (ply: number) => {
      goToMove(ply)
    },
    [goToMove]
  )
  const variation = state.variation
  const { lines } = useOpeningLines()
  const endOfKnown = getEndOfKnown(lines?.game)
  const backToGame = useCallback(() => {
    if (!variation) return
    goToMove(variation.branchIndex)
  }, [variation, goToMove])

  const openedRef = useRef(false)
  useEffect(() => {
    const opening = !openedRef.current
    openedRef.current = true
    const active = activeRef.current
    if (!active) return
    const behavior = reduceMotion ? "auto" : "smooth"

    // Below lg the page scrolls as well, and scrollIntoView would move it
    // down to the list, taking the board out of view on every step. The list
    // scrolls alone, within the part of it that is on the screen; the page
    // follows only when the list opens on a move that still does not fit.
    const list = active.closest("[data-slot=scroll-area-viewport]")
    if (list && window.matchMedia("(width < 64rem)").matches) {
      const move = active.getBoundingClientRect()
      const box = list.getBoundingClientRect()
      const bottom = Math.max(
        Math.min(box.bottom, window.innerHeight),
        box.top + move.height
      )
      const top =
        Math.min(0, move.top - box.top) || Math.max(0, move.bottom - bottom)
      if (top !== 0) {
        list.scrollBy({ top, behavior: opening ? "instant" : behavior })
      }
      if (!opening) return
    }

    active.scrollIntoView({ block: "nearest", behavior })
    // The marker takes a row, so the move may need to scroll back into view.
  }, [state.currentMoveIndex, state.variationIndex, endOfKnown, reduceMotion])

  if (state.history.length === 0) {
    return (
      <div className="flex h-full items-start justify-center px-2 pt-4 text-center text-sm text-muted-foreground lg:items-center lg:pt-0">
        <p className="lg:hidden">{t("analysis.noMovesYetTab")}</p>
        <p className="hidden lg:block xl:hidden">
          {t("analysis.noMovesYetAbove")}
        </p>
        <p className="hidden xl:block">{t("analysis.noMovesYetSide")}</p>
      </div>
    )
  }

  const rows = buildMoveRows(state.history, state.initialFen, endOfKnown)
  // The variation is listed under the row of the main move it replaces.
  const variationRow = variation
    ? (rows.find((row) =>
        [row.white?.ply, row.black?.ply].includes(variation.branchIndex + 1)
      ) ?? rows.at(-1))
    : undefined

  const renderCell = (entry: PlyEntry | undefined) =>
    entry ? (
      <MoveButton
        ply={entry.ply}
        move={entry.move}
        isActive={
          state.variationIndex === null && state.currentMoveIndex === entry.ply
        }
        showClassification={analysisVisible}
        activeRef={activeRef}
        onSelect={handleSelect}
      />
    ) : (
      <span className="px-1 text-muted-foreground">…</span>
    )

  return (
    <ScrollArea className="h-full">
      <ol
        data-testid="move-list"
        data-ply={state.currentMoveIndex}
        className="grid grid-cols-[2.5rem_1fr_1fr] gap-y-0.5 font-mono text-sm"
      >
        {rows.map((row) => (
          <Fragment key={firstPly(row)}>
            {firstPly(row) - 1 === endOfKnown ? (
              <li
                data-testid="end-of-known"
                className="col-span-3 flex items-center gap-2 py-0.5 font-sans text-xs text-muted-foreground before:flex-1 before:border-t before:border-dashed before:border-muted-foreground/60 after:flex-1 after:border-t after:border-dashed after:border-muted-foreground/60"
              >
                {t("opening.endOfKnown")}
              </li>
            ) : null}
            <li className="col-span-3 grid grid-cols-subgrid">
              <span className="flex items-center justify-end pr-1 text-right text-muted-foreground">
                {row.moveNumber}.
              </span>
              {renderCell(row.white)}
              {row.black ? renderCell(row.black) : <span />}
            </li>
            {variation && row === variationRow ? (
              <VariationLine
                variation={variation}
                initialFen={state.initialFen}
                activeIndex={state.variationIndex}
                endOfKnown={getEndOfKnown(lines?.variation)}
                activeRef={activeRef}
                showClassification={analysisVisible}
                onSelect={goToVariationMove}
                onBack={backToGame}
                onDelete={deleteVariation}
              />
            ) : null}
          </Fragment>
        ))}
      </ol>
      {state.meta.result ? (
        <p className="mt-2 text-center font-mono text-sm font-semibold text-muted-foreground">
          {state.meta.result}
        </p>
      ) : null}
    </ScrollArea>
  )
}
