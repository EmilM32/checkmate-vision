import { Chess } from "chess.js"

export function splitUci(uci: string) {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }
}

/** The move in SAN, or null when it is not legal in the position. */
export function toSan(fen: string, uci: string): string | null {
  try {
    return new Chess(fen).move(splitUci(uci)).san
  } catch {
    return null
  }
}

/** Moves in SAN from the starting position, as UCI. */
export function toUciLine(moves: { san: string }[]): string[] {
  const chess = new Chess()
  return moves.map(({ san }) => chess.move(san).lan)
}
