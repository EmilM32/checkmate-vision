"use client"

import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react"

import { useI18n } from "@/hooks/use-i18n"
import { getBoardCells, stepSquare } from "@/lib/chess/board-cells"
import { getMoveTargets, type ClickResult } from "@/lib/chess/click-move"
import { getSideToMove } from "@/lib/engine/eval"

type BoardGridProps = {
  fen: string
  boardFlipped: boolean
  selectedSquare: string | null
  /** The move that led to the position, in SAN. */
  lastSan: string | null
  /** The same as a click on the square. */
  onPress: (square: string) => ClickResult
}

/**
 * The squares for the keyboard and the screen reader: one Tab stop, arrows
 * between the squares, Enter or Space to pick up a piece and to put it down.
 * The pointer goes through to the board below.
 */
export function BoardGrid({
  fen,
  boardFlipped,
  selectedSquare,
  lastSan,
  onPress,
}: BoardGridProps) {
  const { t } = useI18n()
  const gridRef = useRef<HTMLDivElement>(null)
  const hintId = useId()
  // Null until the board has had the focus, so a flip starts from the near side.
  const [cursor, setCursor] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const [message, setMessage] = useState("")
  const current = cursor ?? (boardFlipped ? "e7" : "e2")

  const cells = useMemo(
    () => getBoardCells(fen, boardFlipped),
    [fen, boardFlipped]
  )
  const targets = useMemo(
    () =>
      new Map(
        selectedSquare
          ? getMoveTargets(fen, selectedSquare).map((target) => [
              target.square,
              target.capture,
            ])
          : []
      ),
    [fen, selectedSquare]
  )
  const pieceOn = (square: string) =>
    cells.flat().find((cell) => cell.square === square)?.piece

  // Only someone on the board hears the moves; others may be reading.
  const [spokenFen, setSpokenFen] = useState(fen)
  if (spokenFen !== fen) {
    setSpokenFen(fen)
    const mover = getSideToMove(fen) === "w" ? "b" : "w"
    setMessage(
      focused && lastSan ? `${t(`board.side.${mover}`)}: ${lastSan}` : ""
    )
  }

  function press(square: string) {
    const result = onPress(square)
    if (result.type === "move") {
      setMessage("")
    } else if (result.square) {
      const to = getMoveTargets(fen, result.square).map(
        (target) => target.square
      )
      const picked = `${t(`board.pieces.${pieceOn(square)}`)} ${square}`
      setMessage(
        to.length > 0
          ? t("board.picked", { piece: picked, squares: to.join(", ") })
          : t("board.noMoves", { piece: picked })
      )
    } else if (selectedSquare) {
      setMessage(
        square === selectedSquare
          ? t("board.dropped")
          : t("board.illegal", { square })
      )
    } else {
      setMessage(t(`board.notMovable.${getSideToMove(fen)}`, { square }))
    }
  }

  function handleKeyDown(event: KeyboardEvent) {
    // With Shift, the arrows go between the mistakes of the game.
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      if (!event.repeat) press(current)
      return
    }
    if (event.key === "Escape" && selectedSquare) {
      // The board itself puts the piece down.
      setMessage(t("board.dropped"))
      return
    }
    const next = stepSquare(current, event.key, boardFlipped)
    if (!next) return
    // Prevented at the edge too, so the page does not step through the game.
    event.preventDefault()
    gridRef.current
      ?.querySelector<HTMLElement>(`[data-cell="${next}"]`)
      ?.focus({ preventScroll: true })
  }

  function describe(square: string, piece: string | null) {
    const parts = [
      square,
      piece ? t(`board.pieces.${piece}`) : t("board.empty"),
    ]
    if (targets.has(square)) {
      parts.push(t(targets.get(square) ? "board.canTake" : "board.canMove"))
    }
    return parts.join(", ")
  }

  return (
    <>
      <div
        ref={gridRef}
        role="grid"
        aria-label={t("board.label")}
        aria-describedby={hintId}
        data-testid="board-grid"
        data-export-ignore
        className="pointer-events-none absolute inset-0 z-22 grid grid-rows-8"
        onKeyDown={handleKeyDown}
        onFocus={(event) => {
          setFocused(true)
          // A screen reader can put the focus on any square by itself.
          setCursor(event.target.dataset.cell ?? null)
        }}
        onBlur={() => setFocused(false)}
      >
        {cells.map((row) => (
          <div key={row[0]!.square[1]} role="row" className="grid grid-cols-8">
            {row.map(({ square, piece }) => (
              <div
                key={square}
                role="gridcell"
                data-cell={square}
                tabIndex={square === current ? 0 : -1}
                aria-label={describe(square, piece)}
                aria-selected={square === selectedSquare || undefined}
                // Two colors: one of them stands out on every square. The
                // outline stays when the system forces its own colors.
                className="focus-visible:shadow-[inset_0_0_0_6px_#fff] focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-blue-700"
                // Some screen readers click the square itself.
                onClick={() => press(square)}
              />
            ))}
          </div>
        ))}
      </div>
      <p id={hintId} hidden>
        {t("board.hint")}
      </p>
      <p role="status" className="sr-only" data-testid="board-message">
        {message}
      </p>
    </>
  )
}
