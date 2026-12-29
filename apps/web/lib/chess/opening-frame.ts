import type { OpeningMove } from "@/lib/chess/openings"

/** Thickness of the strip around the board, in px. */
export const FRAME_WIDTH = 34

const MAX_MOVES = 11
const MIN_LENGTH = 34
// Fits "Nbxd7+" along the top edge.
const ENGINE_LENGTH = 60
// Half of the space between two tiles, with the rounding stroke of a tile.
const TILE_INSET = 3
// A tile that would end this close to a corner ends before it.
const CORNER_SNAP = 5

export const LABEL_SIZE = 13
const LABEL_CHAR = LABEL_SIZE * 0.6 // Geist Mono
const LABEL_SPACE = 4

type Point = [x: number, y: number]

export type FrameTile = {
  /**
   * UCI of the move, "rest" for the moves over the limit, or "engine" for the
   * place kept for a move of the engine.
   */
  key: string
  label: string
  rest: boolean
  points: Point[]
  /** Where the label goes, or null when the tile is too small for it. */
  text: { x: number; y: number; rotate: 0 | 90 | -90 } | null
  /** The middle of its longest part: top, right, bottom or left side. */
  middle: { x: number; y: number; side: number; length: number }
}

/** Splits 1 by weight, but gives each weight at least `min`. */
export function shareLength(weights: number[], min: number): number[] {
  if (min * weights.length >= 1) return weights.map(() => 1 / weights.length)

  const small = new Set<number>()
  for (;;) {
    const free = 1 - small.size * min
    const sum = weights.reduce(
      (total, weight, index) => (small.has(index) ? total : total + weight),
      0
    )
    const next = weights.findIndex(
      (weight, index) => !small.has(index) && (weight / sum) * free < min
    )
    if (next < 0) {
      return weights.map((weight, index) =>
        small.has(index) ? min : (weight / sum) * free
      )
    }
    small.add(next)
  }
}

/**
 * Tiles with the known moves on a strip inside a `width` x `height` box, from
 * the middle of the top edge clockwise. The length of a tile follows the number
 * of games with its move.
 * With `showRest` it has the moves over the limit; the last tile, always in the
 * same place, then stands for the first ones. With `engineTile` the strip ends
 * with an empty tile of a fixed length, so that a move the engine finds or drops
 * later does not shift the others.
 */
export function layoutFrame(
  moves: OpeningMove[],
  width: number,
  height: number,
  showRest = false,
  engineTile = false
): FrameTile[] {
  const w = width - 2 * FRAME_WIDTH
  const h = height - 2 * FRAME_WIDTH
  if (moves.length === 0 || w <= 0 || h <= 0) return []

  // Distances go along the inner edge of the strip.
  const perimeter = 2 * (w + h)
  const corners = [w / 2, w / 2 + h, (3 * w) / 2 + h, (3 * w) / 2 + 2 * h]
  const sideAt = (distance: number, end: boolean) =>
    corners.filter((corner) => (end ? corner < distance : corner <= distance))
      .length % 4

  function point(distance: number, side: number, out: number): Point {
    const left = FRAME_WIDTH - out
    const top = FRAME_WIDTH - out
    const right = FRAME_WIDTH + w + out
    const bottom = FRAME_WIDTH + h + out
    switch (side) {
      case 0: {
        const fromMiddle =
          distance > perimeter / 2 ? distance - perimeter : distance
        return [FRAME_WIDTH + w / 2 + fromMiddle, top]
      }
      case 1:
        return [right, FRAME_WIDTH + distance - corners[0]!]
      case 2:
        return [FRAME_WIDTH + w - (distance - corners[1]!), bottom]
      default:
        return [left, FRAME_WIDTH + h - (distance - corners[2]!)]
    }
  }

  function corner(index: number, out: number): Point {
    const right = index < 2
    const bottom = index === 1 || index === 2
    return [
      right ? FRAME_WIDTH + w + out : FRAME_WIDTH - out,
      bottom ? FRAME_WIDTH + h + out : FRAME_WIDTH - out,
    ]
  }

  const shown =
    moves.length <= MAX_MOVES + 1
      ? moves
      : showRest
        ? moves.slice(MAX_MOVES)
        : moves.slice(0, MAX_MOVES)
  const rest = moves.length - shown.length
  const items = shown.map(({ uci, san, games }) => ({
    key: uci,
    label: san,
    rest: false,
    // One more, so that moves without any games share the strip evenly.
    weight: games + 1,
  }))
  if (rest > 0) {
    items.push({ key: "rest", label: `+${rest}`, rest: true, weight: 0 })
  }

  const shared = perimeter - (engineTile ? ENGINE_LENGTH : 0)
  let distance = 0
  const ends = shareLength(
    items.map(({ weight }) => weight),
    MIN_LENGTH / shared
  ).map((share) => {
    distance += share * shared
    const near = corners.find((at) => Math.abs(at - distance) < CORNER_SNAP)
    return near === undefined ? distance : near - CORNER_SNAP
  })
  ends[ends.length - 1] = shared
  if (engineTile) {
    items.push({ key: "engine", label: "", rest: false, weight: 0 })
    ends.push(perimeter)
  }

  return items.map(({ key, label, rest: isRest }, index) => {
    const from = (index === 0 ? 0 : ends[index - 1]!) + TILE_INSET
    const to = ends[index]! - TILE_INSET
    const inside = corners.flatMap((at, i) => (at > from && at < to ? [i] : []))
    const edge = (out: number): Point[] => [
      point(from, sideAt(from, false), out),
      ...inside.map((i) => corner(i, out)),
      point(to, sideAt(to, true), out),
    ]

    // The label goes on the longest straight part, corner squares included.
    const stops = [from, ...inside.map((i) => corners[i]!), to]
    const parts = stops.slice(1).map((stop, i) => ({
      side: sideAt(stop, true),
      start: stops[i]! - (i > 0 ? FRAME_WIDTH : 0),
      end: stop + (i < inside.length ? FRAME_WIDTH : 0),
    }))
    const { side, start, end } = parts.reduce((longest, part) =>
      part.end - part.start > longest.end - longest.start ? part : longest
    )
    const length = end - start
    const [x, y] = point((start + end) / 2, side, FRAME_WIDTH / 2)
    const labelWidth = label.length * LABEL_CHAR + LABEL_SPACE
    const labelHeight = LABEL_SIZE + LABEL_SPACE
    const upright = side % 2 === 1
    const across = upright ? labelHeight : labelWidth
    const fits =
      across <= length && (upright ? labelWidth : labelHeight) <= FRAME_WIDTH
    const turned =
      (upright ? labelWidth : labelHeight) <= length &&
      (upright ? labelHeight : labelWidth) <= FRAME_WIDTH

    return {
      key,
      label,
      rest: isRest,
      points: [
        ...edge(FRAME_WIDTH - TILE_INSET + 1),
        ...edge(TILE_INSET - 1).reverse(),
      ],
      text: fits
        ? { x, y, rotate: 0 }
        : turned
          ? { x, y, rotate: side === 1 ? 90 : -90 }
          : null,
      middle: { x, y, side, length },
    }
  })
}
