import { describe, expect, it } from "vitest"

import { indexOpenings, searchOpenings } from "@/lib/chess/opening-search"
import { runAtOnce } from "@/lib/slices"

const index = runAtOnce(
  indexOpenings(
    [
      { eco: "B10", name: "Caro-Kann Defense" },
      { eco: "B12", name: "Caro-Kann Defense: Advance Variation" },
      { eco: "C60", name: "Ruy Lopez" },
      { eco: "D80", name: "Grünfeld Defense" },
      { eco: "C30", name: "King's Gambit" },
      { eco: "D10", name: "Slav Defense" },
    ].map((opening) => ({ ...opening, moves: [], games: 0 }))
  )
)
const find = (query: string) =>
  searchOpenings(index, query).map(({ eco }) => eco)

describe("searchOpenings", () => {
  it.each([
    ["an English name", "caro-kann", ["B10", "B12"]],
    ["words in any order", "advance caro", ["B12"]],
    ["the Polish name of a family", "partia hiszpańska", ["C60"]],
    ["a Polish name without its accents", "slowianska", ["D10"]],
    ["another accent", "grunfeld", ["D80"]],
    ["an apostrophe left out", "kings", ["C30"]],
    ["an ECO code", "b12", ["B12"]],
    ["the start of an ECO code", "B1", ["B10", "B12"]],
    ["nothing like it", "ann", []],
    ["spaces only", "  ", []],
  ])("finds by %s", (_, query, ecos) => {
    expect(find(query)).toEqual(ecos)
  })
})
