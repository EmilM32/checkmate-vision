import { describe, expect, it } from "vitest"
import { Chess, DEFAULT_POSITION } from "chess.js"

import type { MoveEntry } from "@/context/game-context"
import {
  formatClock,
  getClockAt,
  getMaterialSummary,
} from "@/lib/chess/player-info"

function move(san: string, clock: number | null): MoveEntry {
  return {
    san,
    fen: "",
    scoreBefore: null,
    scoreAfter: null,
    delta: null,
    classification: null,
    clock,
  }
}

/** The positions after each of `sans`, played from `initialFen`. */
function play(sans: string[], initialFen = DEFAULT_POSITION) {
  const chess = new Chess(initialFen)
  return sans.map((san) => {
    chess.move(san)
    return { fen: chess.fen() }
  })
}

describe("getMaterialSummary", () => {
  it("reports nothing captured at the start", () => {
    expect(getMaterialSummary(DEFAULT_POSITION, [])).toEqual({
      white: { captured: [], advantage: 0 },
      black: { captured: [], advantage: 0 },
    })
  })

  it("groups the captures of a game, most valuable first", () => {
    const line = play("e4 d5 exd5 Qxd5 Nc3 Qxg2 Bxg2 Nc6 Bxc6+ bxc6".split(" "))
    const summary = getMaterialSummary(DEFAULT_POSITION, line)

    expect(summary.white).toEqual({
      captured: [
        { piece: "q", count: 1 },
        { piece: "n", count: 1 },
        { piece: "p", count: 1 },
      ],
      advantage: 8,
    })
    expect(summary.black).toEqual({
      captured: [
        { piece: "b", count: 1 },
        { piece: "p", count: 2 },
      ],
      advantage: 0,
    })
  })

  it("counts an en passant capture", () => {
    const line = play("e4 a6 e5 d5 exd6".split(" "))

    expect(getMaterialSummary(DEFAULT_POSITION, line).white.captured).toEqual([
      { piece: "p", count: 1 },
    ])
  })

  it("does not count a promoted pawn as captured", () => {
    // White takes three pawns and the rook it promotes on; Black only takes
    // the queen that came from the pawn.
    const line = play("a4 b5 axb5 a6 bxa6 Bb7 axb7 Nc6 bxa8=Q Qxa8".split(" "))

    const promoted = getMaterialSummary(DEFAULT_POSITION, line.slice(0, -1))
    expect(promoted.black.captured).toEqual([])
    expect(promoted.white.captured).toEqual([
      { piece: "r", count: 1 },
      { piece: "b", count: 1 },
      { piece: "p", count: 2 },
    ])
    expect(getMaterialSummary(DEFAULT_POSITION, line).black.captured).toEqual([
      { piece: "q", count: 1 },
    ])
  })

  it("estimates captures before a set-up position", () => {
    // White has captured a knight and a pawn, Black a pawn.
    const summary = getMaterialSummary(
      "r1bqkbnr/ppp2ppp/8/4p3/4P3/8/PPP2PPP/RNBQKBNR w KQkq - 0 5",
      []
    )

    expect(summary.white).toEqual({
      captured: [
        { piece: "n", count: 1 },
        { piece: "p", count: 1 },
      ],
      advantage: 3,
    })
    expect(summary.black).toEqual({
      captured: [{ piece: "p", count: 1 }],
      advantage: 0,
    })
  })

  it("treats extra pieces of a set-up position as promoted pawns", () => {
    const summary = getMaterialSummary("4k3/8/8/8/8/8/8/QQ2K3 w - - 0 1", [])

    expect(summary.black.captured).toEqual([
      { piece: "r", count: 2 },
      { piece: "b", count: 2 },
      { piece: "n", count: 2 },
      { piece: "p", count: 7 },
    ])
    expect(summary.white.advantage).toBe(18)
  })

  it("adds captures played from a set-up position with Black to move", () => {
    const fen = "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBN1 b Qkq - 0 2"

    expect(getMaterialSummary(fen, play(["dxe4"], fen)).black.captured).toEqual(
      [
        { piece: "r", count: 1 },
        { piece: "p", count: 1 },
      ]
    )
  })
})

describe("getClockAt", () => {
  const history = [
    move("e4", 180),
    move("e5", 179),
    move("Nf3", 175),
    move("Nc6", null),
  ]

  it("returns the clock of the side's latest move", () => {
    expect(getClockAt(history, 3, DEFAULT_POSITION, "white")).toBe(175)
    expect(getClockAt(history, 3, DEFAULT_POSITION, "black")).toBe(179)
    expect(getClockAt(history, 2, DEFAULT_POSITION, "white")).toBe(180)
  })

  it("returns null before the side has moved or without a clock", () => {
    expect(getClockAt(history, 0, DEFAULT_POSITION, "white")).toBeNull()
    expect(getClockAt(history, 1, DEFAULT_POSITION, "black")).toBeNull()
    expect(getClockAt(history, 4, DEFAULT_POSITION, "black")).toBeNull()
  })

  it("uses the side to move of a set-up position", () => {
    const blackFirst = "4k3/8/8/8/8/8/4P3/4K3 b - - 0 40"
    expect(getClockAt(history, 1, blackFirst, "black")).toBe(180)
    expect(getClockAt(history, 1, blackFirst, "white")).toBeNull()
  })
})

describe("formatClock", () => {
  it("formats minutes and hours", () => {
    expect(formatClock(65.7)).toBe("1:05")
    expect(formatClock(3723)).toBe("1:02:03")
    expect(formatClock(-3)).toBe("0:00")
  })
})
