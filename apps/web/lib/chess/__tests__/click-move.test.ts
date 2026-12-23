import { describe, expect, it } from "vitest"

import { getMoveTargets, resolveSquareClick } from "@/lib/chess/click-move"

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
const squares = (fen: string, square: string) =>
  getMoveTargets(fen, square)
    .map(({ square, capture }) => (capture ? `x${square}` : square))
    .sort()

describe("getMoveTargets", () => {
  it("lists the squares a piece can go to", () => {
    expect(squares(START, "g1")).toEqual(["f3", "h3"])
    expect(squares(START, "f1")).toEqual([])
  })

  it("marks captures, en passant included", () => {
    expect(squares("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2", "e5")).toEqual([
      "e6",
      "xd6",
    ])
  })

  it("lists castling as a king move", () => {
    expect(squares("4k3/8/8/8/8/8/8/4K2R w K - 0 1", "e1")).toContain("g1")
  })

  it("lists a promotion square once", () => {
    expect(squares("8/4P1k1/8/8/8/8/8/4K3 w - - 0 1", "e7")).toEqual(["e8"])
  })

  it("leaves out moves that expose the king", () => {
    expect(squares("4r1k1/8/8/8/8/8/4N3/4K3 w - - 0 1", "e2")).toEqual([])
  })

  it("gives nothing for an empty square, the other side or a bad FEN", () => {
    expect(squares(START, "e4")).toEqual([])
    expect(squares(START, "e7")).toEqual([])
    expect(squares("nonsense", "e2")).toEqual([])
  })
})

describe("resolveSquareClick", () => {
  it("picks up a piece of the side to move only", () => {
    expect(resolveSquareClick(START, null, "e2")).toEqual({
      type: "select",
      square: "e2",
    })
    for (const square of ["e7", "e4"]) {
      expect(resolveSquareClick(START, null, square)).toEqual({
        type: "select",
        square: null,
      })
    }
  })

  it("picks up nothing in a position it cannot read", () => {
    expect(resolveSquareClick("nonsense", null, "e2")).toEqual({
      type: "select",
      square: null,
    })
  })

  it("plays a legal move with the picked-up piece", () => {
    expect(resolveSquareClick(START, "e2", "e4")).toEqual({
      type: "move",
      from: "e2",
      to: "e4",
    })
  })

  it("switches to another own piece", () => {
    expect(resolveSquareClick(START, "e2", "g1")).toEqual({
      type: "select",
      square: "g1",
    })
  })

  it("puts the piece down on its own square or an illegal one", () => {
    for (const square of ["e2", "e5", "e7"]) {
      expect(resolveSquareClick(START, "e2", square)).toEqual({
        type: "select",
        square: null,
      })
    }
  })
})
