import { describe, expect, it } from "vitest"

import type { GameState } from "@/context/game-context"
import { parsePgn } from "@/lib/chess/fen-pgn"
import {
  branchVariation,
  playMove,
  positionFromParsedGame,
} from "@/lib/chess/game-line"
import { buildPgn } from "@/lib/chess/game-pgn"
import { SAMPLE_GAME_PGN } from "@/lib/chess/sample-game"

function load(pgn: string): GameState {
  const parsed = parsePgn(pgn)
  if (!parsed.ok) throw new Error(parsed.error)
  return positionFromParsedGame(parsed.data)
}

const movetext = (state: GameState) => buildPgn(state).split("\n\n")[1]!.trim()

describe("buildPgn", () => {
  it("gives back a game that loads as the same game", () => {
    const game = load(SAMPLE_GAME_PGN)
    const pgn = buildPgn(game)

    expect(load(pgn)).toEqual(game)
    expect(pgn).toContain('[Event "Hoogovens"]\n[Site "Wijk aan Zee"]')
    expect(pgn).toContain('[Date "1999.01.20"]')
  })

  it("keeps the clock times", () => {
    const game = load(
      "1. e4 {[%clk 1:02:03]} e5 {[%clk 0:00:09.5]} 2. Nf3 {[%clk 0:10:00]} *"
    )

    expect(movetext(game)).toBe(
      "1. e4 {[%clk 1:02:03]} 1... e5 {[%clk 0:00:09.5]} 2. Nf3 {[%clk 0:10:00]} *"
    )
    expect(load(buildPgn(game))).toEqual(game)
  })

  it("starts from a set-up position with Black to move", () => {
    const fen = "4k3/8/8/8/8/8/4P3/4K3 b - - 0 40"
    const game = load(`[SetUp "1"]\n[FEN "${fen}"]\n\n40... Kd7 41. e4 Ke6 *`)

    expect(buildPgn(game)).toContain(`[SetUp "1"]\n[FEN "${fen}"]`)
    expect(movetext(game)).toBe("40... Kd7 41. e4 Ke6 *")
    expect(load(buildPgn(game))).toEqual(game)
  })

  it("puts the variation after the move it replaces", () => {
    const game = load("1. e4 e5 2. Nf3 Nc6 1-0")

    const white = playMove(branchVariation(game, 2, "f2f4")!, "e5", "f4")!
    expect(movetext(white)).toBe("1. e4 e5 2. Nf3 (2. f4 exf4) 2... Nc6 1-0")

    const black = branchVariation(game, 1, "c7c5")!
    expect(movetext(black)).toBe("1. e4 e5 (1... c5) 2. Nf3 Nc6 1-0")
    expect(load(buildPgn(black)).history).toEqual(game.history)
  })
})
