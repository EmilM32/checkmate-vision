import { Chess } from "chess.js"
import { describe, expect, it } from "vitest"

import { createOpeningBook, type OpeningsData } from "@/lib/chess/openings"
import { positionKey } from "@/lib/chess/position-key.mjs"
import data from "@/lib/chess/openings-data.json"

const book = createOpeningBook(data)

function fenAfter(...moves: string[]): string {
  const game = new Chess()
  moves.forEach((move) => game.move(move))
  return game.fen()
}

describe("opening book", () => {
  it("names a known line", () => {
    const italian = book.find(fenAfter("e4", "e5", "Nf3", "Nc6", "Bc4"))

    expect(italian?.opening).toEqual({ eco: "C50", name: "Italian Game" })
  })

  it("lists the known moves, the most named lines first", () => {
    const start = book.find(fenAfter())
    const lines = start?.moves.map((move) => move.lines) ?? []

    expect(start?.opening).toBeNull()
    expect(start?.moves).toHaveLength(20)
    expect(start?.moves).toContainEqual({
      san: "e4",
      uci: "e2e4",
      lines: expect.any(Number),
      opening: { eco: "B00", name: "King's Pawn Game" },
    })
    expect(lines).toEqual([...lines].sort((a, b) => b - a))
  })

  it("counts the named lines after a move, the new position included", () => {
    // All 3865 names are reachable from the start.
    const linesAfter = (san: string, ...before: string[]) =>
      book.find(fenAfter(...before))?.moves.find((move) => move.san === san)
        ?.lines

    expect(linesAfter("e4")).toBeLessThan(3865)
    expect(linesAfter("e4")).toBeGreaterThan(linesAfter("c5", "e4") ?? 0)
    // Two names are left here: the position after 5. O-O and the Gent Gambit.
    const last = ["Nh3", "d5", "g3", "e5", "f4", "Bxh3", "Bxh3", "exf4"]
    expect(book.find(fenAfter(...last))?.moves).toHaveLength(1)
    expect(linesAfter("O-O", ...last)).toBe(2)
  })

  it("never goes around in a circle", () => {
    // 3... Nb8 is a named line, but 4. Bf1 only takes the bishop back.
    const spanish = ["e4", "e5", "Nf3", "Nc6", "Bb5"]
    const replies = book.find(fenAfter(...spanish))?.moves ?? []
    expect(replies[0]?.san).toBe("a6")
    expect(replies.find(({ san }) => san === "Nb8")?.lines).toBe(4)

    const done = new Set<string>()
    const visit = (fen: string, path: string[]) => {
      expect(path).not.toContain(positionKey(fen))
      if (done.has(positionKey(fen))) return
      for (const { san } of book.find(fen)?.moves ?? []) {
        visit(new Chess(fen).move(san).after, [...path, positionKey(fen)])
      }
      done.add(positionKey(fen))
    }
    visit(fenAfter(), [])
    expect(done.size).toBeGreaterThan(7000)
  })

  it("finds the same position after another order of moves", () => {
    const direct = book.find(fenAfter("d4", "Nf6", "c4", "e6", "Nc3"))
    const transposed = book.find(fenAfter("c4", "e6", "Nc3", "Nf6", "d4"))

    expect(direct).not.toBeNull()
    expect(transposed).toBe(direct)
  })

  it("ignores the move counters of a FEN", () => {
    const fen = fenAfter("e4").replace("0 1", "7 30")

    expect(book.find(fen)?.opening?.name).toBe("King's Pawn Game")
  })

  it("does not know a position outside the set", () => {
    expect(book.find(fenAfter("a3", "a6", "h3", "h6", "Ra2"))).toBeNull()
  })

  it("agrees with chess.js on the moves and the positions they lead to", () => {
    // Every way through the first plies: castling and en passant come later.
    const seen = new Set<string>()
    let shown = [fenAfter()]
    for (let ply = 0; ply < 3; ply++) {
      const next: string[] = []
      for (const fen of shown) {
        for (const { san, uci, opening } of book.find(fen)?.moves ?? []) {
          const move = new Chess(fen).move(san)
          expect(move.lan).toBe(uci)
          const after = book.find(move.after)
          expect(after, `${fen} ${san}`).not.toBeNull()
          expect(opening).toEqual(after?.opening)
          if (!seen.has(move.after)) next.push(move.after)
          seen.add(move.after)
        }
      }
      shown = next
    }
    expect(seen.size).toBeGreaterThan(400)
  })

  it("keeps castling rights and en passant apart", () => {
    const enPassant = fenAfter("d4", "c5", "d5", "e5")
    expect(enPassant).toContain(" e6 ")
    expect(book.find(enPassant)?.opening?.name).toBe(
      "Benoni Defense: Old Benoni"
    )
    expect(book.find(enPassant.replace(" e6 ", " - "))).toBeNull()

    const castled = fenAfter("e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4")
    expect(book.find(castled)).not.toBeNull()
    expect(book.find(castled.replace("KQkq", "KQ"))).toBeNull()
  })
})

describe("damaged openings data", () => {
  const small: OpeningsData = {
    keys: "8/8/8/8/8/8/8/8/w/-/-\n///////R/b//",
    lines: "1\n1",
    moves: "a2a3 a3 1\n",
    openings: "\nA00 Test Opening",
  }

  it("reads the small example that the cases below damage", () => {
    const { find } = createOpeningBook(small)

    expect(find("8/8/8/8/8/8/8/8 w - - 0 1")?.moves).toHaveLength(1)
    expect(find("8/8/8/8/8/8/8/R b - - 0 1")?.opening?.eco).toBe("A00")
  })

  it.each([
    ["a missing row", { lines: "1" }],
    ["a move to a position that is not there", { moves: "a2a3 a3 9\n" }],
    ["a move without a target", { moves: "a2a3 a3\n" }],
    ["a count that is not a number", { lines: "1\nx" }],
    ["a position that no move leads to", { moves: "\n" }],
    ["a cut key", { keys: "8/8/8/8 w\n///////R/b//" }],
    ["no data", { keys: "", lines: "", moves: "", openings: "" }],
  ])("throws on %s", (_, damage) => {
    expect(() => createOpeningBook({ ...small, ...damage })).toThrow(/Damaged/)
  })
})
