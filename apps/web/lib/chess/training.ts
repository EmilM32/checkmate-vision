import type { Opening, OpeningMove } from "@/lib/chess/openings"

/** A line to play from memory, in UCI from the starting position. */
export type TrainingLine = {
  moves: string[]
  opening: Opening | null
}

/**
 * "other" is a known move that this line does not have. "outside" leads to no
 * known position.
 */
export type MoveCheck = "right" | "other" | "outside"

/** The move to play: the one of the line, or after it the most played one. */
export function getAnswer(
  line: string[],
  ply: number,
  known: OpeningMove[]
): string | null {
  return line[ply] ?? known[0]?.uci ?? null
}

/** After the end of the line every known move is right. */
export function checkMove(
  line: string[],
  ply: number,
  known: OpeningMove[],
  uci: string
): MoveCheck {
  if (line[ply] === uci) return "right"
  if (!known.some((move) => move.uci === uci)) return "outside"
  return ply < line.length ? "other" : "right"
}

/**
 * The reply of the opponent. Common moves come up more often, and a move that
 * nobody played only when there is no other.
 *
 * @param random From 0 up to, but not including, 1.
 */
export function pickReply(
  line: string[],
  ply: number,
  known: OpeningMove[],
  random: number
): string | null {
  if (ply < line.length) return line[ply]!
  const total = known.reduce((sum, { games }) => sum + games, 0)
  let left = random * total
  for (const { uci, games } of known) {
    if (left < games) return uci
    left -= games
  }
  return known[0]?.uci ?? null
}
