import type { PieceSymbol } from "chess.js"

import type { MoveEntry } from "@/context/game-context"
import { getMoveNumbering, getPlyColor } from "@/lib/chess/move-numbering"

export type CapturablePiece = Exclude<PieceSymbol, "k">
type Side = "white" | "black"

const START_COUNTS: Record<CapturablePiece, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
}

const PIECE_VALUES: Record<CapturablePiece, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
}

const CAPTURE_ORDER: CapturablePiece[] = ["q", "r", "b", "n", "p"]

type PieceCounts = Record<CapturablePiece, number>

export type CapturedGroup = { piece: CapturablePiece; count: number }

export type SideMaterial = {
  // Opponent pieces this side has captured, most valuable first.
  captured: CapturedGroup[]
  // Material lead in pawns; 0 for the side that is not ahead.
  advantage: number
}

function countPieces(fen: string) {
  const counts = {
    white: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    black: { q: 0, r: 0, b: 0, n: 0, p: 0 },
  } satisfies Record<Side, PieceCounts>

  for (const char of fen.split(" ")[0] ?? "") {
    const type = char.toLowerCase() as CapturablePiece
    if (!(type in START_COUNTS)) continue
    counts[char === type ? "black" : "white"][type] += 1
  }

  return counts
}

// Pieces of one side missing from a position without a known past. Extra
// queens, rooks, bishops and knights must be promoted pawns, so those pawns
// were not captured.
function countMissing(counts: PieceCounts): PieceCounts {
  const missing = { q: 0, r: 0, b: 0, n: 0, p: 0 }
  let promoted = 0

  for (const type of CAPTURE_ORDER) {
    const difference = START_COUNTS[type] - counts[type]
    missing[type] = Math.max(0, difference)
    if (type !== "p") promoted += Math.max(0, -difference)
  }
  missing.p = Math.max(0, missing.p - promoted)

  return missing
}

/**
 * Captures and material lead after `line`, the moves played from
 * `initialFen`. Captures on the line are counted exactly; the ones before a
 * set-up position can only be estimated from the pieces it lacks.
 */
export function getMaterialSummary(
  initialFen: string,
  line: Pick<MoveEntry, "fen">[]
): Record<Side, SideMaterial> {
  let counts = countPieces(initialFen)
  const lost = {
    white: countMissing(counts.white),
    black: countMissing(counts.black),
  }
  let mover: Side = initialFen.split(" ")[1] === "b" ? "black" : "white"

  for (const { fen } of line) {
    const next = countPieces(fen)
    // Only the opponent can lose a piece to a move. The mover's own counts
    // change on a promotion, which is not a capture.
    const opponent = mover === "white" ? "black" : "white"
    for (const type of CAPTURE_ORDER) {
      lost[opponent][type] += Math.max(
        0,
        counts[opponent][type] - next[opponent][type]
      )
    }
    counts = next
    mover = opponent
  }

  const materialOf = (side: Side) =>
    CAPTURE_ORDER.reduce(
      (sum, type) => sum + counts[side][type] * PIECE_VALUES[type],
      0
    )
  const groupsOf = (pieces: PieceCounts) =>
    CAPTURE_ORDER.filter((piece) => pieces[piece] > 0).map((piece) => ({
      piece,
      count: pieces[piece],
    }))
  const lead = materialOf("white") - materialOf("black")

  return {
    white: { captured: groupsOf(lost.black), advantage: Math.max(0, lead) },
    black: { captured: groupsOf(lost.white), advantage: Math.max(0, -lead) },
  }
}

// Remaining time of `side` at the current position: the clock recorded with
// that side's latest move. Null until the side has moved or without clocks.
export function getClockAt(
  history: MoveEntry[],
  currentMoveIndex: number,
  initialFen: string,
  side: Side
): number | null {
  const numbering = getMoveNumbering(initialFen)

  for (let ply = Math.min(currentMoveIndex, history.length); ply >= 1; ply--) {
    if (getPlyColor(ply, numbering) !== side) continue
    return history[ply - 1]?.clock ?? null
  }

  return null
}

export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = String(seconds % 60).padStart(2, "0")

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${secs}`
    : `${minutes}:${secs}`
}
