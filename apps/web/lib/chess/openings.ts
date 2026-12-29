import { positionKey } from "@/lib/chess/position-key.mjs"

/** The shape of `openings-data.json`, made by `scripts/build-openings.mjs`. */
export type OpeningsData = {
  /**
   * One line per position in every column below. The first is the starting
   * position, with its key split by "/". Each other key leaves out the parts
   * that it shares with the first position that has a move leading to it.
   */
  keys: string
  /** Named lines from the position on, itself included. */
  lines: string
  /** "e7e5 e5 12": UCI, SAN and how many lines below the new position is. */
  moves: string
  /** "C50 Italian Game", or empty for a position without a name. */
  openings: string
}

export type Opening = { eco: string; name: string }

export type OpeningMove = {
  san: string
  uci: string
  /** Known lines with a name after this move. Not how often it is played. */
  lines: number
  /** The name of the position after this move, when it has its own. */
  opening: Opening | null
}

export type OpeningPosition = {
  /** Only when this exact position has a name. */
  opening: Opening | null
  /** Moves to other known positions, the most named lines first. */
  moves: OpeningMove[]
}

export type OpeningBook = {
  /** The position, reached by any order of moves, or null outside the book. */
  find: (fen: string) => OpeningPosition | null
}

const KEY_PARTS = 11 // Eight ranks, side to move, castling, en passant.

function damaged(index: number): Error {
  return new Error(`Damaged openings data at position ${index}`)
}

function parseOpening(text: string): Opening | null {
  if (!text) return null
  const space = text.indexOf(" ")
  return { eco: text.slice(0, space), name: text.slice(space + 1) }
}

/** Throws on data that does not fit together, so it is never half loaded. */
export function createOpeningBook(data: OpeningsData): OpeningBook {
  const keys = data.keys.split("\n")
  const lines = data.lines.split("\n").map(Number)
  const moves = data.moves.split("\n")
  const openings = data.openings.split("\n")
  if ([lines, moves, openings].some(({ length }) => length !== keys.length)) {
    throw new Error("Damaged openings data: columns of different length")
  }

  const names = openings.map(parseOpening)
  const book = new Map<string, OpeningPosition>()
  const keyParts: string[][] = []
  keyParts[0] = keys[0]!.split("/")

  for (let index = 0; index < keys.length; index++) {
    const parts = keyParts[index]
    if (parts?.length !== KEY_PARTS || parts.includes("")) throw damaged(index)

    const position: OpeningPosition = {
      opening: names[index]!,
      moves: [],
    }
    for (const move of moves[index] ? moves[index]!.split(",") : []) {
      const [uci, san, offset] = move.split(" ")
      const target = index + Number(offset)
      const count = lines[target]
      if (!uci || !san || !count) throw damaged(index)

      position.moves.push({ san, uci, lines: count, opening: names[target]! })
      keyParts[target] ??= keys[target]!.split("/").map(
        (part, i) => part || parts[i] || ""
      )
    }
    const key = `${parts.slice(0, 8).join("/")} ${parts.slice(8).join(" ")}`
    book.set(key, position)
  }

  return { find: (fen) => book.get(positionKey(fen)) ?? null }
}
