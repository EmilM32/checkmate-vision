import { describe, expect, it } from "vitest"

import {
  layoutFrame,
  shareLength,
  type FrameTile,
} from "@/lib/chess/opening-frame"
import { createOpeningBook } from "@/lib/chess/openings"
import data from "@/lib/chess/openings-data.json"
import games from "@/lib/chess/openings-games.json"

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
const move = (san: string, count: number) => ({
  san,
  uci: san,
  games: count,
  share: null,
  results: null,
  opening: null,
})

function area({ points }: FrameTile): number {
  const sum = points.reduce((total, [x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length]!
    return total + x * nextY - nextX * y
  }, 0)
  return Math.abs(sum) / 2
}

describe("shareLength", () => {
  it("splits by weight and adds up to one", () => {
    expect(shareLength([3, 1], 0.1)).toEqual([0.75, 0.25])
  })

  it("keeps the smallest share and takes it from the others", () => {
    const shares = shareLength([90, 9, 1], 0.1)

    expect(shares[2]).toBe(0.1)
    expect(shares[1]).toBe(0.1)
    expect(shares[0]).toBeCloseTo(0.8)
  })

  it("splits evenly when there is no room for the smallest share", () => {
    expect(shareLength([5, 1], 0.6)).toEqual([0.5, 0.5])
  })
})

describe("layoutFrame", () => {
  it("has nothing to draw without moves or size", () => {
    expect(layoutFrame([], 700, 670)).toEqual([])
    expect(layoutFrame([move("e4", 1)], 0, 0)).toEqual([])
  })

  it("puts the moves over the limit on one tile with their number", () => {
    const moves = Array.from({ length: 20 }, (_, i) => move(`m${i}`, 20 - i))
    const tiles = layoutFrame(moves, 700, 670)

    expect(tiles).toHaveLength(12)
    expect(tiles.at(-1)).toMatchObject({ label: "+9", rest: true })
    // One move over the limit takes the place of the tile with the number.
    expect(layoutFrame(moves.slice(0, 12), 700, 670).at(-1)?.rest).toBe(false)
  })

  it("shows the moves over the limit, with the way back in the same place", () => {
    const moves = Array.from({ length: 20 }, (_, i) => move(`m${i}`, 20 - i))
    const first = layoutFrame(moves, 700, 670)
    const rest = layoutFrame(moves, 700, 670, true)

    expect(rest.map(({ label }) => label)).toEqual([
      ...moves.slice(11).map(({ san }) => san),
      "+11",
    ])
    const { x, side } = first.at(-1)!.middle
    expect(rest.at(-1)?.middle).toMatchObject({ x: expect.closeTo(x), side })
  })

  it("keeps a place for the engine that does not depend on its move", () => {
    const moves = Array.from({ length: 20 }, (_, i) => move(`m${i}`, 20 - i))
    const first = layoutFrame(moves, 700, 670, false, true)
    const rest = layoutFrame(moves, 700, 670, true, true)

    for (const tiles of [first, rest]) {
      expect(tiles.at(-1)).toMatchObject({ key: "engine", text: { rotate: 0 } })
      expect(tiles.at(-1)!.middle.length).toBeCloseTo(54)
      expect(tiles.at(-2)?.rest).toBe(true)
    }
    expect(rest.at(-2)?.middle.x).toBeCloseTo(first.at(-2)!.middle.x)
  })

  it("makes a tile with twice the games twice as long", () => {
    const [first, second] = layoutFrame(
      [move("e4", 2000), move("d4", 1000)],
      700,
      670
    )

    expect(area(first!) / area(second!)).toBeCloseTo(2, 0)
  })

  it("shares the strip evenly between moves without games", () => {
    const [first, second] = layoutFrame(
      [move("e4", 0), move("d4", 0)],
      700,
      670
    )

    expect(area(first!)).toBeCloseTo(area(second!))
  })

  // Sizes from small windows to large ones, and each corner of the strip.
  const positions = createOpeningBook(data, games)
  const known = [START]
    .concat(
      "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
      "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2"
    )
    .map((fen) => positions.find(fen)!.moves)

  it("covers the strip and stays inside it at every size", () => {
    for (const moves of known) {
      for (let size = 400; size <= 1100; size += 7) {
        const [width, height] = [size + 28, size]
        const tiles = layoutFrame(moves, width, height)
        // Each corner of the strip belongs to exactly one tile.
        for (const x of [2, width - 2]) {
          for (const y of [2, height - 2]) {
            const owners = tiles.filter(({ points }) =>
              points.some(([px, py]) => px === x && py === y)
            )
            expect(owners).toHaveLength(1)
          }
        }
        for (const { points, text } of tiles) {
          expect(text).not.toBeNull()
          for (const [x, y] of points) {
            expect(x).toBeGreaterThanOrEqual(0)
            expect(x).toBeLessThanOrEqual(width)
            expect(y).toBeGreaterThanOrEqual(0)
            expect(y).toBeLessThanOrEqual(height)
          }
        }
      }
    }
  })
})
