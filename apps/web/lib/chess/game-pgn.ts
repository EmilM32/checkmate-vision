import { DEFAULT_POSITION } from "chess.js"

import type { GameState, MoveEntry } from "@/context/game-context"
import {
  formatPlyLabel,
  getMoveNumbering,
  getPlyColor,
  type MoveNumbering,
} from "@/lib/chess/move-numbering"

function formatClock(clock: number): string {
  const milliseconds = Math.round(clock * 1000)
  const minutes = Math.floor(milliseconds / 60_000)
  const seconds = (milliseconds % 60_000) / 1000
  const pad = (value: number) => (value < 10 ? `0${value}` : String(value))
  return `${Math.floor(minutes / 60)}:${pad(minutes % 60)}:${pad(seconds)}`
}

// Black's move carries its number only at the start of a line and after a
// comment or a variation.
function moveText(
  move: MoveEntry,
  ply: number,
  numbering: MoveNumbering,
  numbered: boolean
): string {
  return numbered || getPlyColor(ply, numbering) === "white"
    ? `${formatPlyLabel(ply, numbering)} ${move.san}`
    : move.san
}

function tagLines(state: GameState): string[] {
  const { meta, initialFen } = state
  const tags: [string, string | null | undefined][] = [
    // The seven tags every PGN has, in their fixed order.
    ["Event", meta.event ?? "?"],
    ["Site", meta.site ?? "?"],
    ["Date", meta.date ?? "????.??.??"],
    ["Round", meta.round ?? "?"],
    ["White", meta.white ?? "?"],
    ["Black", meta.black ?? "?"],
    ["Result", meta.result ?? "*"],
    ["WhiteElo", meta.whiteElo],
    ["BlackElo", meta.blackElo],
  ]
  if (initialFen !== DEFAULT_POSITION) {
    tags.push(["SetUp", "1"], ["FEN", initialFen])
  }
  return tags
    .filter(([, value]) => value)
    .map(([name, value]) => `[${name} "${value!.replaceAll('"', "'")}"]`)
}

/** The whole game as PGN, with clock times and the variation. */
export function buildPgn(state: GameState): string {
  const { history, variation } = state
  const numbering = getMoveNumbering(state.initialFen)
  const movetext: string[] = []
  let numbered = true

  history.forEach((move, index) => {
    movetext.push(moveText(move, index + 1, numbering, numbered))
    numbered = false

    if (typeof move.clock === "number") {
      movetext.push(`{[%clk ${formatClock(move.clock)}]}`)
      numbered = true
    }
    // A variation follows the move it replaces.
    if (variation?.branchIndex === index && variation.moves.length > 0) {
      const line = variation.moves.map((entry, i) =>
        moveText(entry, index + 1 + i, numbering, i === 0)
      )
      movetext.push(`(${line.join(" ")})`)
      numbered = true
    }
  })
  movetext.push(state.meta.result ?? "*")

  return `${tagLines(state).join("\n")}\n\n${movetext.join(" ")}\n`
}
