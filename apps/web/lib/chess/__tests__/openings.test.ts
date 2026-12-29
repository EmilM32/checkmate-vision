import { Chess } from "chess.js"
import { describe, expect, it } from "vitest"

import {
  createOpeningBook,
  loadOpeningBook,
  type OpeningsData,
  type OpeningsGames,
} from "@/lib/chess/openings"
import { positionKey } from "@/lib/chess/position-key.mjs"
import data from "@/lib/chess/openings-data.json"
import games from "@/lib/chess/openings-games.json"
import { runAtOnce } from "@/lib/slices"

const book = createOpeningBook(data, games)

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

  it("lists the known moves, the most played first", () => {
    const start = book.find(fenAfter())
    const counts = start?.moves.map((move) => move.games) ?? []

    expect(start?.opening).toBeNull()
    expect(start?.moves).toHaveLength(20)
    expect(start?.moves[0]).toEqual({
      san: "e4",
      uci: "e2e4",
      games: expect.any(Number),
      share: expect.any(Number),
      results: {
        white: expect.any(Number),
        draws: expect.any(Number),
        black: expect.any(Number),
      },
      opening: { eco: "B00", name: "King's Pawn Game" },
    })
    expect(counts).toEqual([...counts].sort((a, b) => b - a))
    // Every first move is known, so they cover all the counted games.
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(games.games)
  })

  it("has no part of the games over the whole", () => {
    const seen = new Set<string>()
    const visit = (fen: string, ply: number) => {
      if (ply === 4 || seen.has(positionKey(fen))) return
      seen.add(positionKey(fen))
      const moves = book.find(fen)?.moves ?? []
      const shares = moves.map(({ share }) => share ?? 0)
      expect(shares.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1.000001)
      for (const { san, results } of moves) {
        if (results) {
          const { white, draws, black } = results
          expect(white + draws + black).toBeCloseTo(1)
        }
        visit(new Chess(fen).move(san).after, ply + 1)
      }
    }
    visit(fenAfter(), 0)
    expect(seen.size).toBeGreaterThan(400)
  })

  it("never goes around in a circle", () => {
    // 3... Nb8 is a named line, but 4. Bf1 only takes the bishop back.
    const retreat = ["e4", "e5", "Nf3", "Nc6", "Bb5", "Nb8"]
    const replies = book.find(fenAfter(...retreat))?.moves ?? []
    expect(replies.map(({ san }) => san)).not.toContain("Bf1")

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
    source: "test",
    keys: "8/8/8/8/8/8/8/8/w/-/-\n///////R/b//\n//////R//b//",
    moves: "a2a3 a3 1,b2b3 b3 2\n\n",
    openings: "\nA00 Test Opening\n",
  }
  const played: OpeningsGames = {
    openings: "test",
    positions: "400\n3\n0",
    moves: ",100 60 40\n\n",
  }

  it("reads the small example that the cases below damage", () => {
    const { find } = createOpeningBook(small, played)

    expect(find("8/8/8/8/8/8/8/R b - - 0 1")?.opening?.eco).toBe("A00")
    // Sorted by games, though the file has the other order.
    expect(find("8/8/8/8/8/8/8/8 w - - 0 1")?.moves).toEqual([
      {
        san: "b3",
        uci: "b2b3",
        games: 200,
        share: 0.5,
        results: { white: 0.5, draws: 0.3, black: 0.2 },
        opening: null,
      },
      {
        san: "a3",
        uci: "a2a3",
        games: 0,
        share: 0,
        results: null,
        opening: { eco: "A00", name: "Test Opening" },
      },
    ])
  })

  it("gives no percentages for a few games", () => {
    const few = { ...played, positions: "99\n3\n0", moves: ",50 9 40\n\n" }
    const { find } = createOpeningBook(small, few)

    expect(find("8/8/8/8/8/8/8/8 w - - 0 1")?.moves[0]).toMatchObject({
      games: 99,
      share: null,
      results: null,
    })
  })

  it.each([
    ["a missing row", { openings: "" }],
    [
      "a move to a position that is not there",
      { moves: "a2a3 a3 9,b2b3 b3 2\n\n" },
    ],
    ["a move without a target", { moves: "a2a3 a3,b2b3 b3 2\n\n" }],
    ["a position that no move leads to", { moves: "\n\n" }],
    ["a cut key", { keys: "8/8/8/8 w\n///////R/b//\n//////R//b//" }],
    ["no data", { keys: "", moves: "", openings: "" }],
  ])("throws on %s", (_, damage) => {
    expect(() => createOpeningBook({ ...small, ...damage }, played)).toThrow(
      /Damaged/
    )
  })

  it.each([
    ["for other openings", { openings: "older" }],
    ["with a missing row", { positions: "400\n3" }],
    ["with a missing move", { moves: "100 60 40\n\n" }],
    ["with a missing result", { moves: ",100 60\n\n" }],
    ["with a count that is not a number", { moves: ",100 x 40\n\n" }],
    ["with a total that is not a number", { positions: "x\n3\n0" }],
  ])("throws on games %s", (_, damage) => {
    expect(() => createOpeningBook(small, { ...played, ...damage })).toThrow(
      /Damaged/
    )
  })
})

describe("named openings", () => {
  const named = runAtOnce(book.listNamed())

  it("has every name once, the most played first", () => {
    const listed = new Set(data.openings.split("\n").filter(Boolean))
    const names = named.map(({ eco, name }) => `${eco} ${name}`)
    const counts = named.map((opening) => opening.games)

    expect(new Set(names)).toEqual(listed)
    expect(names).toHaveLength(listed.size)
    expect(counts).toEqual([...counts].sort((a, b) => b - a))
  })

  it("leads to them with legal moves", () => {
    // Every tenth, because chess.js takes a while.
    const sample = named.filter((_, i) => i % 10 === 0)
    for (const { eco, name, moves } of sample) {
      const game = new Chess()
      for (const { san, uci } of moves) {
        const played = game.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci[4],
        })
        expect(played.san).toBe(san)
      }
      expect(book.find(game.fen())?.opening).toEqual({ eco, name })
    }
  })
})

describe("loadOpeningBook", () => {
  it("gives the same book in slices", async () => {
    const sliced = await loadOpeningBook(data, games)
    for (const fen of [fenAfter(), fenAfter("e4", "c5"), fenAfter("d4")]) {
      expect(sliced.find(fen)).toEqual(book.find(fen))
    }
  })

  it("refuses damaged data as a whole", async () => {
    const damaged = { ...games, positions: `${games.positions}\n1` }
    await expect(loadOpeningBook(data, damaged)).rejects.toThrow("Damaged")
  })
})
