import { Chess } from "chess.js"

// Skoczek, goniec, wieża, hetman. The king is K in both languages, and none of
// these letters names a piece in English, so both notations work side by side.
const POLISH_PIECES: Record<string, string> = { S: "N", G: "B", W: "R", H: "Q" }

// Only a leading capital and the letter after "=" can name a piece. A small
// letter is a file: `bxc3` is a pawn and `Bxc3` a bishop, `h4` and `Hh4` alike.
export function normalizeMoveText(text: string): string {
  return text
    .trim()
    .replace(/^[SGWH]/, (letter) => POLISH_PIECES[letter]!)
    .replace(/=([a-z])/i, (_, letter: string) => {
      const piece = letter.toUpperCase()
      return `=${POLISH_PIECES[piece] ?? piece}`
    })
}

export type TypedMove =
  | { ok: true; from: string; to: string; promotion?: string }
  | { ok: false; reason: "illegal" | "promotion" }

// The piece after the last rank: `e8=Q`, `e8Q`, `e7e8q`.
const PROMOTION_PIECE = /[18]=?[qrbn]/i

export function parseTypedMove(fen: string, text: string): TypedMove {
  const san = normalizeMoveText(text)
  const move = tryMove(fen, san)
  // chess.js reads `hxg8` as a promotion to a knight, so ask for the piece.
  if (move?.promotion && !PROMOTION_PIECE.test(san)) {
    return { ok: false, reason: "promotion" }
  }
  if (move) {
    return {
      ok: true,
      from: move.from,
      to: move.to,
      promotion: move.promotion,
    }
  }
  // `e8` alone is a legal move with the piece left out.
  const reason = tryMove(fen, `${san}=Q`) ? "promotion" : "illegal"
  return { ok: false, reason }
}

function tryMove(fen: string, san: string) {
  try {
    return new Chess(fen).move(san)
  } catch {
    return null
  }
}
