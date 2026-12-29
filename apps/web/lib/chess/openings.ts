import { positionKey } from "@/lib/chess/position-key.mjs"
import { runAtOnce, runInSlices } from "@/lib/slices"

/** The shape of `openings-data.json`, made by `scripts/build-openings.mjs`. */
export type OpeningsData = {
  source: string
  /**
   * One line per position in every column below. The first is the starting
   * position, with its key split by "/". Each other key leaves out the parts
   * that it shares with the first position that has a move leading to it.
   */
  keys: string
  /** "e7e5 e5 12": UCI, SAN and how many lines below the new position is. */
  moves: string
  /** "C50 Italian Game", or empty for a position without a name. */
  openings: string
}

/** The shape of `openings-games.json`, made by `scripts/build-popularity.mjs`. */
export type OpeningsGames = {
  /** The openings data that the games were counted for. */
  openings: string
  /** One line per position: games that went on from it, with any move. */
  positions: string
  /**
   * One line per position: "120 9 101", won by White, drawn and won by Black,
   * for each move in the order of `OpeningsData.moves`. Empty without games.
   */
  moves: string
}

export type Opening = { eco: string; name: string }

export type OpeningMove = {
  san: string
  uci: string
  /** Games with this move among those counted. */
  games: number
  /** Its part of the games from the position, or null when they are too few. */
  share: number | null
  /** The parts of its games by result, or null when they are too few. */
  results: { white: number; draws: number; black: number } | null
  /** The name of the position after this move, when it has its own. */
  opening: Opening | null
}

export type OpeningPosition = {
  /** Only when this exact position has a name. */
  opening: Opening | null
  /** Moves to other known positions, the most played first. */
  moves: OpeningMove[]
}

export type NamedOpening = Opening & {
  /** The usual order of moves that leads to it. */
  moves: { san: string; uci: string }[]
  /** Counted games that went on from it. */
  games: number
}

export type OpeningBook = {
  /** The position, reached by any order of moves, or null outside the book. */
  find: (fen: string) => OpeningPosition | null
  /** Lists every name once, the most played first, with stops on the way. */
  listNamed: () => Generator<void, NamedOpening[]>
}

/** With fewer games a percentage says little. */
const MIN_GAMES = 100
const KEY_PARTS = 11 // Eight ranks, side to move, castling, en passant.

function damaged(index: number): Error {
  return new Error(`Damaged openings data at position ${index}`)
}

function parseOpening(text: string): Opening | null {
  if (!text) return null
  const space = text.indexOf(" ")
  return { eco: text.slice(0, space), name: text.slice(space + 1) }
}

/** @returns Games by result; throws on a damaged entry. */
function parseResults(text: string, index: number): number[] {
  const results = text ? text.split(" ").map(Number) : [0, 0, 0]
  if (results.length !== 3 || !results.every(Number.isInteger)) {
    throw damaged(index)
  }
  return results
}

type Edge = { from: number; san: string; uci: string; target: number }

/**
 * Each name with the shortest way to it. Of the ways of one length it takes the
 * one whose last move was played the most, and so on back to the start.
 */
function* listNames(
  names: (Opening | null)[],
  edges: (Edge & { games: number })[][],
  totals: number[]
): Generator<void, NamedOpening[]> {
  const ways = new Map<
    number,
    { depth: number; last: Edge | null; games: number }
  >([[0, { depth: 0, last: null, games: 0 }]])
  // A Map also visits what is added to it during the loop, so this goes from
  // the start outwards.
  for (const [index, { depth }] of ways) {
    if (index % 100 === 0) yield
    for (const edge of edges[index]!) {
      const known = ways.get(edge.target)
      if (!known) {
        ways.set(edge.target, {
          depth: depth + 1,
          last: edge,
          games: edge.games,
        })
      } else if (known.depth === depth + 1 && edge.games > known.games) {
        known.last = edge
        known.games = edge.games
      }
    }
  }

  const byName = new Map<string, number>()
  for (const [index] of ways) {
    const opening = names[index]
    // The first one is the closest to the start.
    const id = opening && `${opening.eco} ${opening.name}`
    if (id && !byName.has(id)) byName.set(id, index)
  }
  yield
  const named: NamedOpening[] = []
  for (const index of byName.values()) {
    const moves: NamedOpening["moves"] = []
    for (let last = ways.get(index)!.last; last;) {
      moves.push({ san: last.san, uci: last.uci })
      last = ways.get(last.from)!.last
    }
    named.push({
      ...names[index]!,
      moves: moves.reverse(),
      games: totals[index]!,
    })
    if (named.length % 100 === 0) yield
  }
  return named.sort(
    (a, b) => b.games - a.games || a.moves.length - b.moves.length
  )
}

/**
 * Throws on data that does not fit together, so it is never half loaded. It
 * stops now and then, because a slow phone needs up to half a second for all.
 */
function* buildBook(
  data: OpeningsData,
  games: OpeningsGames
): Generator<void, OpeningBook> {
  const keys = data.keys.split("\n")
  const moves = data.moves.split("\n")
  const openings = data.openings.split("\n")
  const totals = games.positions.split("\n").map(Number)
  const played = games.moves.split("\n")
  if (
    games.openings !== data.source ||
    [moves, openings, totals, played].some(
      ({ length }) => length !== keys.length
    )
  ) {
    throw new Error("Damaged openings data: files that do not match")
  }

  const names = openings.map(parseOpening)
  const book = new Map<string, OpeningPosition>()
  const edges: (Edge & { games: number })[][] = []
  const keyParts: string[][] = []
  keyParts[0] = keys[0]!.split("/")

  for (let index = 0; index < keys.length; index++) {
    if (index % 100 === 99) yield
    const parts = keyParts[index]
    if (parts?.length !== KEY_PARTS || parts.includes("")) throw damaged(index)

    const position: OpeningPosition = {
      opening: names[index]!,
      moves: [],
    }
    const list = moves[index] ? moves[index]!.split(",") : []
    const results = list.length > 0 ? played[index]!.split(",") : []
    const total = totals[index]!
    if (results.length !== list.length || !Number.isInteger(total)) {
      throw damaged(index)
    }
    edges[index] = []
    list.forEach((move, i) => {
      const [uci, san, offset] = move.split(" ")
      const target = index + Number(offset)
      const key = keys[target]
      if (!uci || !san || !key) throw damaged(index)

      const [white, draws, black] = parseResults(results[i]!, index) as [
        number,
        number,
        number,
      ]
      const count = white + draws + black
      edges[index]!.push({ from: index, san, uci, target, games: count })
      position.moves.push({
        san,
        uci,
        games: count,
        share: total < MIN_GAMES ? null : count / total,
        results:
          count < MIN_GAMES
            ? null
            : {
                white: white / count,
                draws: draws / count,
                black: black / count,
              },
        opening: names[target]!,
      })
      keyParts[target] ??= key
        .split("/")
        .map((part, i) => part || parts[i] || "")
    })
    // A stable sort: moves without games stay with the most named lines first.
    position.moves.sort((a, b) => b.games - a.games)
    const key = `${parts.slice(0, 8).join("/")} ${parts.slice(8).join(" ")}`
    book.set(key, position)
  }

  return {
    find: (fen) => book.get(positionKey(fen)) ?? null,
    listNamed: () => listNames(names, edges, totals),
  }
}

/** Builds the book in one go. */
export function createOpeningBook(
  data: OpeningsData,
  games: OpeningsGames
): OpeningBook {
  return runAtOnce(buildBook(data, games))
}

/** Builds the book in short slices, so that the page can respond meanwhile. */
export function loadOpeningBook(
  data: OpeningsData,
  games: OpeningsGames
): Promise<OpeningBook> {
  return runInSlices(buildBook(data, games))
}
