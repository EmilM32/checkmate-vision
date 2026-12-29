import { describe, expect, it } from "vitest"

import type { OpeningMove } from "@/lib/chess/openings"
import { checkMove, getAnswer, pickReply } from "@/lib/chess/training"
import { toSan, toUciLine } from "@/lib/chess/uci"

const LINE = ["e2e4", "c7c6"]

function known(...moves: [string, number][]): OpeningMove[] {
  return moves.map(([uci, games]) => ({
    uci,
    san: uci,
    games,
    share: null,
    results: null,
    opening: null,
  }))
}

describe("checkMove", () => {
  const moves = known(["e2e4", 5], ["d2d4", 3])

  it("wants the move of the line, not only a known one", () => {
    expect(checkMove(LINE, 0, moves, "e2e4")).toBe("right")
    expect(checkMove(LINE, 0, moves, "d2d4")).toBe("other")
    expect(checkMove(LINE, 0, moves, "a2a4")).toBe("outside")
  })

  it("takes any known move after the line", () => {
    expect(checkMove(LINE, 2, moves, "d2d4")).toBe("right")
    expect(checkMove(LINE, 2, moves, "a2a4")).toBe("outside")
  })
})

describe("getAnswer", () => {
  it("gives the line first, then the most played move", () => {
    const moves = known(["d2d4", 9], ["g1f3", 2])
    expect(getAnswer(LINE, 1, moves)).toBe("c7c6")
    expect(getAnswer(LINE, 2, moves)).toBe("d2d4")
    expect(getAnswer(LINE, 2, [])).toBeNull()
  })
})

describe("pickReply", () => {
  const moves = known(["d7d5", 75], ["d7d6", 25], ["a7a6", 0])

  it("follows the line", () => {
    expect(pickReply(LINE, 1, moves, 0.99)).toBe("c7c6")
  })

  it("picks a common move more often and an unplayed one never", () => {
    expect(pickReply(LINE, 2, moves, 0)).toBe("d7d5")
    expect(pickReply(LINE, 2, moves, 0.74)).toBe("d7d5")
    expect(pickReply(LINE, 2, moves, 0.76)).toBe("d7d6")
    expect(pickReply(LINE, 2, moves, 0.9999)).toBe("d7d6")
  })

  it("plays an unplayed move when there is no other", () => {
    expect(pickReply(LINE, 2, known(["a7a6", 0]), 0.5)).toBe("a7a6")
    expect(pickReply(LINE, 2, [], 0.5)).toBeNull()
  })
})

describe("UCI", () => {
  it("reads a line in SAN, with castling", () => {
    const moves = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "O-O"]
    expect(toUciLine(moves.map((san) => ({ san }))).at(-1)).toBe("e1g1")
  })

  it("has no SAN for an illegal move", () => {
    const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
    expect(toSan(start, "g1f3")).toBe("Nf3")
    expect(toSan(start, "e2e5")).toBeNull()
  })
})
