import { describe, expect, it } from "vitest"

import { initialGameState, type GameState } from "@/context/game-context"
import { parsePgn } from "@/lib/chess/fen-pgn"
import {
  isDrawnByRepetition,
  navigateToPly,
  playLine,
  playMove,
  positionFromFen,
  positionFromParsedGame,
  positionFromSnapshot,
} from "@/lib/chess/game-line"

const KNIGHTS_TWICE = "1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8"

function load(pgn: string): GameState {
  const parsed = parsePgn(pgn)
  if (!parsed.ok) throw new Error(`Bad fixture: ${pgn}`)
  return positionFromParsedGame(parsed.data)
}

function play(state: GameState, ...moves: string[]): GameState {
  return moves.reduce((current, move) => {
    const next = playMove(current, move.slice(0, 2), move.slice(2, 4))
    if (!next) throw new Error(`Illegal move in fixture: ${move}`)
    return next
  }, state)
}

describe("isDrawnByRepetition", () => {
  it.each([
    ["no result", KNIGHTS_TWICE],
    ["a drawn result", `[Result "1/2-1/2"]\n\n${KNIGHTS_TWICE} 1/2-1/2`],
  ])("reports a loaded game that ends in one, with %s", (_, pgn) => {
    expect(isDrawnByRepetition(load(pgn))).toBe(true)
  })

  it("keeps the result of a game that was not drawn", () => {
    const won = load(`[Result "1-0"]\n\n${KNIGHTS_TWICE} 1-0`)
    expect(isDrawnByRepetition(won)).toBe(false)
  })

  it("needs the position a third time", () => {
    expect(isDrawnByRepetition(load("1. Nf3 Nf6 2. Ng1 Ng8"))).toBe(false)
    expect(isDrawnByRepetition(load("1. e4"))).toBe(false)
  })

  it("is not reported before the last move", () => {
    const longer = load(`${KNIGHTS_TWICE} 5. e4`)
    expect(isDrawnByRepetition(longer)).toBe(false)
    expect(isDrawnByRepetition(navigateToPly(longer, 8))).toBe(false)
    expect(isDrawnByRepetition(navigateToPly(load(KNIGHTS_TWICE), 4))).toBe(
      false
    )
  })

  it("counts moves played on the board and in a variation", () => {
    const once = ["g1f3", "g8f6", "f3g1", "f6g8"]
    const played = play(load("1. Nf3 Nf6 2. Ng1 Ng8"), ...once)
    expect(played.variation).toBeNull()
    expect(isDrawnByRepetition(played)).toBe(true)

    // The result in the PGN belongs to the game, not to the variation.
    const won = load('[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0')
    const line = play(navigateToPly(won, 2), "b1c3", "b8c6", "c3b1", "c6b8")
    expect(line.variation?.moves).toHaveLength(4)
    expect(isDrawnByRepetition(line)).toBe(false)
    const drawn = play(line, "b1c3", "b8c6", "c3b1", "c6b8")
    expect(isDrawnByRepetition(drawn)).toBe(true)
  })

  it("does not match positions with other castling rights", () => {
    const start = positionFromFen("r3k3/8/8/8/8/8/8/4K2R w K - 0 1")!
    const shuffle = ["h1h2", "a8a7", "h2h1", "a7a8"]
    // The rook has moved, so the start does not count as the first time.
    const twice = play(start, ...shuffle, ...shuffle)
    expect(isDrawnByRepetition(twice)).toBe(false)
    expect(isDrawnByRepetition(play(twice, ...shuffle))).toBe(true)
  })

  it("still holds after a saved session is restored", () => {
    const restored = positionFromSnapshot(load(KNIGHTS_TWICE))
    expect(restored && isDrawnByRepetition(restored)).toBe(true)
  })
})

describe("playLine", () => {
  const caroKann = ["e2e4", "c7c6", "d2d4", "d7d5"]
  const sans = (moves: { san: string }[] = []) => moves.map(({ san }) => san)

  it("plays the moves on an empty board", () => {
    const state = playLine(initialGameState, caroKann)
    expect(sans(state?.history)).toEqual(["e4", "c6", "d4", "d5"])
    expect(state?.currentMoveIndex).toBe(4)
  })

  it("keeps a loaded game and leaves it as a variation", () => {
    const game = load(
      `[White "Morphy"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 1-0`
    )
    const state = playLine(game, caroKann)
    expect(state?.history).toBe(game.history)
    expect(state?.meta).toEqual(game.meta)
    expect(state?.variation?.branchIndex).toBe(1)
    expect(sans(state?.variation?.moves)).toEqual(["c6", "d4", "d5"])
    expect(state?.variationIndex).toBe(3)
  })

  it("only moves along a game that has the line", () => {
    const game = load("1. e4 c6 2. d4 d5 3. e5")
    const state = playLine(game, caroKann)
    expect(state?.history).toBe(game.history)
    expect(state?.variation).toBeNull()
    expect(state?.currentMoveIndex).toBe(4)
  })

  it("starts again from a set-up position", () => {
    const setup = positionFromFen("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1")!
    expect(sans(playLine(setup, caroKann)?.history)).toHaveLength(4)
  })

  it("refuses a line with an illegal move", () => {
    expect(playLine(load("1. d4"), ["e2e4", "e2e4"])).toBeNull()
  })
})
