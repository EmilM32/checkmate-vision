import { Chess, type Square } from "chess.js"

export type MoveTarget = {
  square: string
  capture: boolean
}

/** Squares the piece can go to; a promotion counts once. */
export function getMoveTargets(fen: string, square: string): MoveTarget[] {
  try {
    const moves = new Chess(fen).moves({
      square: square as Square,
      verbose: true,
    })
    const targets = new Map<string, MoveTarget>()
    for (const move of moves) {
      targets.set(move.to, {
        square: move.to,
        capture: move.captured !== undefined,
      })
    }
    return [...targets.values()]
  } catch {
    return []
  }
}

export type ClickResult =
  | { type: "move"; from: string; to: string }
  | { type: "select"; square: string | null }

/** What a click on `square` does while `selected` is picked up. */
export function resolveSquareClick(
  fen: string,
  selected: string | null,
  square: string
): ClickResult {
  if (selected === square) return { type: "select", square: null }
  if (
    selected &&
    getMoveTargets(fen, selected).some((target) => target.square === square)
  ) {
    return { type: "move", from: selected, to: square }
  }

  return { type: "select", square: isOwnPiece(fen, square) ? square : null }
}

function isOwnPiece(fen: string, square: string): boolean {
  try {
    const chess = new Chess(fen)
    return chess.get(square as Square)?.color === chess.turn()
  } catch {
    return false
  }
}
