import { Chess } from "chess.js"
import { describe, expect, it } from "vitest"

import { findOpeningLine } from "@/lib/chess/opening-line"
import { getOpeningName, TRANSLATED_FAMILIES } from "@/lib/chess/opening-names"
import { createOpeningBook } from "@/lib/chess/openings"
import data from "@/lib/chess/openings-data.json"
import games from "@/lib/chess/openings-games.json"

const book = createOpeningBook(data, games)

function find(moves: string, initialFen?: string) {
  const game = new Chess(initialFen)
  const fens = [game.fen()]
  for (const move of moves.split(" ").filter(Boolean)) {
    game.move(move)
    fens.push(game.fen())
  }
  return findOpeningLine(book, fens)
}

describe("findOpeningLine", () => {
  it("names the shown position", () => {
    expect(find("e4 e5 Nf3 Nc6 Bb5")).toEqual({
      opening: { eco: "C60", name: "Ruy Lopez" },
      lastKnown: 5,
    })
  })

  it("has no name before the first move, though the position is known", () => {
    expect(find("")).toEqual({ opening: null, lastKnown: 0 })
  })

  it("keeps the last name on a known position without one", () => {
    // The sample game: 3. Nc3 has no name of its own, 3... g6 has.
    expect(find("e4 d6 d4 Nf6 Nc3")).toMatchObject({
      opening: { eco: "B00", name: "Pirc Defense" },
      lastKnown: 5,
    })
  })

  it("keeps the name and the end after the known moves are over", () => {
    const line = find("e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6")

    expect(line.opening?.eco).toBe("B07")
    expect(line.lastKnown).toBe(7)
  })

  it("moves the end when the line comes back by a transposition", () => {
    // 1. c3 c5 is not in the set, 1. e4 c5 2. c3 is.
    expect(find("c3 c5").lastKnown).toBe(1)
    expect(find("c3 c5 e4")).toEqual({
      opening: { eco: "B22", name: "Sicilian Defense: Alapin Variation" },
      lastKnown: 3,
    })
  })

  it("recognizes a game set up from a FEN by its position", () => {
    const french =
      "rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2"

    expect(find("", french).opening?.name).toBe("French Defense")
    expect(find("d4 d5", french).lastKnown).toBe(2)
  })

  it("finds nothing in a position far from any opening", () => {
    const endgame = "8/5k2/8/8/3K4/8/4P3/8 w - - 0 1"

    expect(find("e4 Ke6", endgame)).toEqual({ opening: null, lastKnown: null })
  })
})

describe("getOpeningName", () => {
  it("gives the family in Polish and the variation in English", () => {
    expect(
      getOpeningName(
        "Sicilian Defense: Najdorf Variation, English Attack",
        "pl"
      )
    ).toEqual({
      family: "Obrona sycylijska",
      translated: true,
      variation: "Najdorf Variation, English Attack",
    })
  })

  it("keeps the English name in the English interface", () => {
    expect(getOpeningName("Ruy Lopez: Berlin Defense", "en")).toEqual({
      family: "Ruy Lopez",
      translated: true,
      variation: "Berlin Defense",
    })
  })

  it("marks a family without a Polish name as English", () => {
    expect(getOpeningName("Amar Opening", "pl")).toEqual({
      family: "Amar Opening",
      translated: false,
      variation: "",
    })
  })

  it("splits a family from an addition after a comma", () => {
    expect(getOpeningName("London System, with Be2", "pl")).toMatchObject({
      family: "System londyński",
      variation: "with Be2",
    })
  })

  it("translates only families that are in the data", () => {
    const families = new Set(
      data.openings
        .split("\n")
        .map((line) => getOpeningName(line.slice(4), "en").family)
    )

    expect(TRANSLATED_FAMILIES.filter((name) => !families.has(name))).toEqual(
      []
    )
  })
})
