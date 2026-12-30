import { Chess, type Color, type PieceSymbol } from "chess.js"

export type BoardCell = {
  square: string
  piece: `${Color}${PieceSymbol}` | null
}

/** The squares as the player sees them, in rows from the top left. */
export function getBoardCells(
  fen: string,
  boardFlipped: boolean
): BoardCell[][] {
  const chess = new Chess(fen)
  const rows = chess.board().map((row, y) =>
    row.map((piece, x): BoardCell => ({
      square: `${"abcdefgh"[x]}${8 - y}`,
      piece: piece && `${piece.color}${piece.type}`,
    }))
  )
  return boardFlipped ? rows.reverse().map((row) => row.reverse()) : rows
}

const STEPS: Record<string, [x: number, y: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

/**
 * The next square in the direction of an arrow key, as the player sees the
 * board. It stops at the edge. Null for any other key.
 */
export function stepSquare(
  square: string,
  key: string,
  boardFlipped: boolean
): string | null {
  const step = STEPS[key]
  if (!step) return null
  const side = boardFlipped ? -1 : 1
  const clamp = (value: number) => Math.max(0, Math.min(7, value))
  const file = clamp("abcdefgh".indexOf(square[0]!) + step[0] * side)
  const rank = clamp(Number(square[1]) - 1 - step[1] * side)
  return `${"abcdefgh"[file]}${rank + 1}`
}
