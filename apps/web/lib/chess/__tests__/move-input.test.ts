import { describe, expect, it } from "vitest"

import { normalizeMoveText, parseTypedMove } from "@/lib/chess/move-input"

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
const PROMOTION = "7k/4P3/8/8/8/8/8/K7 w - - 0 1"
const PROMOTION_CAPTURE =
  "rnbqkbnr/1ppppp1P/8/p7/8/8/PPPPPPP1/RNBQKBNR w KQkq - 0 5"
// The pawn on c3 can be taken by the b2 pawn and by the d4 bishop.
const TWO_CAPTURES = "4k3/8/8/8/3B4/2p5/1P6/4K3 w - - 0 1"
// h4 is free for the h-pawn and for the queen on d8.
const TWO_TO_H4 = "3qk3/8/8/7p/8/8/8/4K3 b - - 0 1"

describe("normalizeMoveText", () => {
  it.each([
    ["Sf3", "Nf3"],
    ["Gb5", "Bb5"],
    ["Wxd8+", "Rxd8+"],
    ["Hh4", "Qh4"],
    ["Ke2", "Ke2"],
    ["e8=H", "e8=Q"],
    ["e8=S+", "e8=N+"],
    ["e8=w", "e8=R"],
    ["exd8=Q", "exd8=Q"],
  ])("reads the piece letters of %s", (typed, expected) => {
    expect(normalizeMoveText(typed)).toBe(expected)
  })

  it.each(["bxc3", "Bxc3", "h4", "gxh8", "Nf3", "O-O", "0-0-0", "e2e4"])(
    "leaves %s as it is",
    (typed) => {
      expect(normalizeMoveText(typed)).toBe(typed)
    }
  )

  it("drops the spaces around the move", () => {
    expect(normalizeMoveText("  Sf3 ")).toBe("Nf3")
  })
})

describe("parseTypedMove", () => {
  it.each([
    [START, "e4", "e2", "e4"],
    [START, "Nf3", "g1", "f3"],
    [START, "Sf3", "g1", "f3"],
    [TWO_CAPTURES, "bxc3", "b2", "c3"],
    [TWO_CAPTURES, "Bxc3", "d4", "c3"],
    [TWO_CAPTURES, "Gxc3", "d4", "c3"],
    [TWO_TO_H4, "h4", "h5", "h4"],
    [TWO_TO_H4, "Hh4", "d8", "h4"],
  ])("finds the piece in %s for %s", (fen, typed, from, to) => {
    expect(parseTypedMove(fen, typed)).toMatchObject({ ok: true, from, to })
  })

  it.each([
    ["e8=H", "q"],
    ["e8=Q", "q"],
    ["e8=S", "n"],
  ])("promotes with %s", (typed, promotion) => {
    expect(parseTypedMove(PROMOTION, typed)).toEqual({
      ok: true,
      from: "e7",
      to: "e8",
      promotion,
    })
  })

  it.each([
    [PROMOTION, "e8"],
    [PROMOTION, "e7e8"],
    [PROMOTION_CAPTURE, "hxg8"],
    [PROMOTION_CAPTURE, "h7g8"],
  ])("asks for the piece when a promotion in %s has none: %s", (fen, typed) => {
    expect(parseTypedMove(fen, typed)).toEqual({
      ok: false,
      reason: "promotion",
    })
  })

  it.each(["hxg8=H", "hxg8=Q", "hxg8Q", "h7g8q"])(
    "promotes on a capture with %s",
    (typed) => {
      expect(parseTypedMove(PROMOTION_CAPTURE, typed)).toEqual({
        ok: true,
        from: "h7",
        to: "g8",
        promotion: "q",
      })
    }
  )

  it("rejects a move that two pieces can make", () => {
    const twoKnights = "4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1"
    expect(parseTypedMove(twoKnights, "Nd2")).toEqual({
      ok: false,
      reason: "illegal",
    })
    expect(parseTypedMove(twoKnights, "Nbd2")).toMatchObject({ from: "b1" })
  })

  it.each(["e5", "Nd4", "bxc3", "abc", "="])("rejects %s", (typed) => {
    expect(parseTypedMove(START, typed)).toEqual({
      ok: false,
      reason: "illegal",
    })
  })
})
