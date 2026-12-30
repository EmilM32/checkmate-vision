"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import dynamic from "next/dynamic"
import type { PieceDropHandlerArgs, SquareHandlerArgs } from "react-chessboard"

import { Skeleton } from "@workspace/ui/components/skeleton"

import { BoardGrid } from "@/components/board/board-grid"
import { MoveHints } from "@/components/board/move-hints"
import { PromotionPicker } from "@/components/board/promotion-picker"

import { useTraining } from "@/context/training-context"
import { useEngine } from "@/hooks/use-engine"
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion"
import { getCurrentLine } from "@/context/game-context"
import { useGame } from "@/hooks/use-game"
import { useUI } from "@/hooks/use-ui"
import { resolveSquareClick, type ClickResult } from "@/lib/chess/click-move"
import { getLastMove } from "@/lib/chess/last-move"
import { isPromotionMove, type PromotionPiece } from "@/lib/chess/promotion"
import { getSideToMove } from "@/lib/engine/eval"

const Chessboard = dynamic(
  () => import("react-chessboard").then((m) => m.Chessboard),
  {
    ssr: false,
    loading: () => <Skeleton className="size-full" />,
  }
)

const HIGHLIGHT_STYLE: React.CSSProperties = {
  background: "radial-gradient(circle, rgba(0,0,0,.1) 25%, transparent 25%)",
  boxShadow: "inset 0 0 1px 4px rgba(255, 170, 0, 0.6)",
}

// The move that led to the shown position (Lichess-like yellow-green tint).
const LAST_MOVE_STYLE: React.CSSProperties = {
  backgroundColor: "rgba(155, 199, 0, 0.41)",
}

const RIGHT_CLICK_HIGHLIGHT_STYLE: React.CSSProperties = {
  backgroundColor: "rgba(255, 170, 0, 0.4)",
}

const INFLUENCE_TARGET_STYLE: React.CSSProperties = {
  background:
    "radial-gradient(circle at center, rgba(56, 189, 248, 0.24) 14%, rgba(56, 189, 248, 0) 72%)",
  boxShadow:
    "inset 0 0 0 4px rgba(56, 189, 248, 0.95), inset 0 0 0 7px rgba(15, 23, 42, 0.35)",
}

type PendingPromotion = {
  from: string
  to: string
  color: "w" | "b"
  byKeyboard: boolean
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    target.isContentEditable
  )
}

const LIGHT_SQUARE_STYLE: React.CSSProperties = {
  backgroundColor: "var(--cv-board-light)",
}
const DARK_SQUARE_STYLE: React.CSSProperties = {
  backgroundColor: "var(--cv-board-dark)",
}
// Theme tokens, so a theme switch repaints the board without JavaScript.
// Weight stays high so coordinates remain readable under the heatmap tint.
// The library draws them over the pieces, which reach under the letters on a
// small board: a halo in the colour of the square keeps them readable there.
const halo = (color: string) =>
  Array.from({ length: 4 }, () => `0 0 2px ${color}`).join(", ")
const COORDINATE_ON_DARK_STYLE: React.CSSProperties = {
  color: "var(--cv-board-coord-on-dark)",
  fontWeight: 600,
  textShadow: halo("var(--cv-board-dark)"),
}
const COORDINATE_ON_LIGHT_STYLE: React.CSSProperties = {
  color: "var(--cv-board-coord-on-light)",
  fontWeight: 600,
  textShadow: halo("var(--cv-board-light)"),
}

export function InteractiveChessboard() {
  const reduceMotion = usePrefersReducedMotion()
  const { state, makeMove: makeGameMove } = useGame()
  const { training, play } = useTraining()
  const makeMove = training ? play : makeGameMove
  const answerUci = training?.feedback?.answer.uci ?? null
  const { state: uiState, dispatch: uiDispatch } = useUI()
  const { state: engineState } = useEngine()
  const analysisVisible = !uiState.guessMode || engineState.guessRevealed

  const [rightClickSquares, setRightClickSquares] = useState<Set<string>>(
    new Set()
  )
  const altKeyRef = useRef(false)
  const [pendingPromotion, setPendingPromotion] =
    useState<PendingPromotion | null>(null)
  // The piece picked up with a click, waiting for the square to go to.
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null)

  const bestMoveUci =
    engineState.pvLines[0]?.pv[0] ?? engineState.bestMove ?? null

  const line = useMemo(() => getCurrentLine(state), [state])
  const lastMove = useMemo(() => {
    return getLastMove(line, line.length, state.initialFen)
  }, [line, state.initialFen])

  const squareStyles = useMemo<Record<string, React.CSSProperties>>(() => {
    const styles: Record<string, React.CSSProperties> = {}

    if (lastMove) {
      styles[lastMove.from] = LAST_MOVE_STYLE
      styles[lastMove.to] = LAST_MOVE_STYLE
    }

    for (const sq of rightClickSquares) {
      styles[sq] = { ...styles[sq], ...RIGHT_CLICK_HIGHLIGHT_STYLE }
    }

    if (
      analysisVisible &&
      uiState.showArrows &&
      bestMoveUci &&
      bestMoveUci.length >= 4
    ) {
      const from = bestMoveUci.slice(0, 2)
      const to = bestMoveUci.slice(2, 4)

      styles[from] = { ...styles[from], ...HIGHLIGHT_STYLE }
      styles[to] = { ...styles[to], ...HIGHLIGHT_STYLE }
    }

    if (answerUci) {
      for (const sq of [answerUci.slice(0, 2), answerUci.slice(2, 4)]) {
        styles[sq] = { ...styles[sq], ...HIGHLIGHT_STYLE }
      }
    }

    if (uiState.showHeatmap && uiState.selectedInfluenceSquare) {
      styles[uiState.selectedInfluenceSquare] = {
        ...(styles[uiState.selectedInfluenceSquare] ?? {}),
        ...INFLUENCE_TARGET_STYLE,
      }
    }

    return styles
  }, [
    analysisVisible,
    answerUci,
    bestMoveUci,
    lastMove,
    rightClickSquares,
    uiState.selectedInfluenceSquare,
    uiState.showArrows,
    uiState.showHeatmap,
  ])

  const handleSquareMouseDown = useCallback(
    (
      _args: { piece: { pieceType: string } | null; square: string },
      e: React.MouseEvent
    ) => {
      if (e.button === 2) {
        altKeyRef.current = e.altKey
      }
    },
    []
  )

  const handleSquareRightClick = useCallback(
    ({ square }: { square: string }) => {
      if (uiState.showHeatmap && altKeyRef.current) {
        uiDispatch({
          type: "UI_SET_INFLUENCE_SQUARE",
          payload: uiState.selectedInfluenceSquare === square ? null : square,
        })
        return
      }

      setRightClickSquares((prev) => {
        const next = new Set(prev)
        if (next.has(square)) {
          next.delete(square)
        } else {
          next.add(square)
        }
        return next
      })
    },
    [uiDispatch, uiState.selectedInfluenceSquare, uiState.showHeatmap]
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return

      if (event.key === "Escape") {
        setPendingPromotion(null)
        setSelectedSquare(null)
        if (uiState.selectedInfluenceSquare) {
          uiDispatch({ type: "UI_CLEAR_INFLUENCE_SQUARE" })
        }
        setRightClickSquares((prev) => (prev.size > 0 ? new Set() : prev))
        return
      }

      if (
        event.key.toLowerCase() === "i" &&
        uiState.showHeatmap &&
        uiState.selectedInfluenceSquare
      ) {
        event.preventDefault()
        uiDispatch({ type: "UI_TOGGLE_INFLUENCE_TRACE" })
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [uiDispatch, uiState.selectedInfluenceSquare, uiState.showHeatmap])

  // Marks, a picked-up piece and a pending promotion belong to the position
  // they were made in.
  const [markedFen, setMarkedFen] = useState(state.fen)
  if (markedFen !== state.fen) {
    setMarkedFen(state.fen)
    setRightClickSquares((prev) => (prev.size > 0 ? new Set() : prev))
    setPendingPromotion(null)
    setSelectedSquare(null)
  }

  const playMove = useCallback(
    (from: string, to: string, byKeyboard = false): boolean => {
      if (isPromotionMove(state.fen, from, to)) {
        // The pawn stays on its square until a piece is chosen in the picker.
        setPendingPromotion({
          from,
          to,
          color: getSideToMove(state.fen),
          byKeyboard,
        })
        return false
      }

      return makeMove(from, to, undefined, state.fen)
    },
    [makeMove, state.fen]
  )

  const clickSquare = useCallback(
    (square: string, byKeyboard = false): ClickResult => {
      setRightClickSquares((prev) => (prev.size > 0 ? new Set() : prev))

      const result = resolveSquareClick(state.fen, selectedSquare, square)
      if (result.type === "select") {
        setSelectedSquare(result.square)
        return result
      }
      setSelectedSquare(null)
      playMove(result.from, result.to, byKeyboard)
      return result
    },
    [playMove, selectedSquare, state.fen]
  )

  const handleSquareClick = useCallback(
    ({ square }: SquareHandlerArgs) => {
      clickSquare(square)
    },
    [clickSquare]
  )

  const handlePieceDrop = useCallback(
    ({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean => {
      // The board starts a drag after one pixel and then sends no click, so a
      // tap with a slight move of the finger ends here.
      if (targetSquare === sourceSquare) {
        clickSquare(sourceSquare)
        return false
      }

      setSelectedSquare(null)
      if (!targetSquare) return false
      return playMove(sourceSquare, targetSquare)
    },
    [clickSquare, playMove]
  )

  const handlePromotionSelect = useCallback(
    (promotion: PromotionPiece) => {
      if (!pendingPromotion) return
      makeMove(pendingPromotion.from, pendingPromotion.to, promotion, state.fen)
      setPendingPromotion(null)
    },
    [makeMove, pendingPromotion, state.fen]
  )

  // From the keyboard the picker takes the focus, and the board gets it back.
  const boardRef = useRef<HTMLDivElement>(null)
  const pickingByKeyboard = pendingPromotion?.byKeyboard ?? false
  useEffect(() => {
    const board = boardRef.current
    if (!pickingByKeyboard || !board) return
    board.querySelector<HTMLElement>("[data-promotion=q]")?.focus()
    return () => {
      // The picker is gone. The player may already be somewhere else.
      if (document.activeElement !== document.body) return
      board
        .querySelector<HTMLElement>("[data-cell][tabindex='0']")
        ?.focus({ preventScroll: true })
    }
  }, [pickingByKeyboard])

  return (
    <div
      ref={boardRef}
      className="relative aspect-square w-full overflow-hidden rounded-r-lg bg-background/60"
      data-testid="board-position"
      data-fen={state.fen}
    >
      {/* A screen reader gets the squares from the grid below. */}
      <div aria-hidden="true" className="size-full">
        <Chessboard
          options={{
            position: state.fen,
            boardOrientation: uiState.boardFlipped ? "black" : "white",
            squareStyles,
            lightSquareStyle: LIGHT_SQUARE_STYLE,
            darkSquareStyle: DARK_SQUARE_STYLE,
            onPieceDrop: handlePieceDrop,
            onSquareRightClick: handleSquareRightClick,
            onSquareMouseDown: handleSquareMouseDown,
            onSquareClick: handleSquareClick,
            animationDurationInMs: reduceMotion ? 0 : 200,
            showAnimations: !reduceMotion,
            // Bolder coordinates than the library default, so they stay
            // legible under the heatmap tint.
            darkSquareNotationStyle: COORDINATE_ON_DARK_STYLE,
            lightSquareNotationStyle: COORDINATE_ON_LIGHT_STYLE,
          }}
        />
      </div>
      <BoardGrid
        fen={state.fen}
        boardFlipped={uiState.boardFlipped}
        selectedSquare={selectedSquare}
        lastSan={line.at(-1)?.san ?? null}
        onPress={(square) => clickSquare(square, true)}
      />
      {selectedSquare ? (
        <MoveHints
          fen={state.fen}
          square={selectedSquare}
          boardFlipped={uiState.boardFlipped}
        />
      ) : null}
      {pendingPromotion ? (
        <PromotionPicker
          square={pendingPromotion.to}
          color={pendingPromotion.color}
          boardFlipped={uiState.boardFlipped}
          onSelect={handlePromotionSelect}
          onCancel={() => setPendingPromotion(null)}
        />
      ) : null}
    </div>
  )
}
