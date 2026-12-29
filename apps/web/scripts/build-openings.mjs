// Builds lib/chess/openings-data.json, the named openings and the moves that
// lead to them. Run it by hand after changing COMMIT: `pnpm openings:build`, and
// then `pnpm openings:games`, because the games follow the order of this file.
// The output depends only on COMMIT and on chess.js.
import { writeFileSync } from "node:fs"
import { join } from "node:path"

import { Chess } from "chess.js"

import { positionKey } from "../lib/chess/position-key.mjs"

const REPOSITORY = "lichess-org/chess-openings"
const COMMIT = "59e11737f4ae5a6495c6052214f1ea540f13d979"
const FILES = ["a", "b", "c", "d", "e"]
const OUTPUT = join(
  import.meta.dirname,
  "..",
  "lib",
  "chess",
  "openings-data.json"
)

/**
 * @typedef {object} Position
 * @property {number} index
 * @property {string} fen
 * @property {string} opening ECO code and name, or empty.
 * @property {Map<string, { san: string, target: Position }>} moves By UCI.
 * @property {number} lines Named positions from here on, this one included.
 */

/** @param {string} file @returns {Promise<string[][]>} */
async function download(file) {
  const url = `https://raw.githubusercontent.com/${REPOSITORY}/${COMMIT}/${file}.tsv`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  const [header, ...rows] = (await response.text()).trim().split(/\r?\n/)
  if (header !== "eco\tname\tpgn") throw new Error(`${url}: new columns`)
  return rows.map((row) => row.split("\t"))
}

/** @type {Map<string, Position>} */
const positions = new Map()

/** @param {string} fen */
function positionAt(fen) {
  const key = positionKey(fen)
  const known = positions.get(key)
  if (known) return known
  const position = {
    index: positions.size,
    fen,
    opening: "",
    moves: new Map(),
    lines: 0,
  }
  positions.set(key, position)
  return position
}

const start = positionAt(new Chess().fen())
/** Moves that are part of a listed line, by position and UCI. */
const listed = new Set()
const rows = (await Promise.all(FILES.map(download))).flat()

for (const [eco, name, pgn] of rows) {
  let position = start
  for (const token of pgn.split(" ")) {
    if (/^\d+\./.test(token)) continue
    const move = new Chess(position.fen).move(token)
    const target = positionAt(move.after)
    position.moves.set(move.lan, { san: move.san, target })
    listed.add(`${position.index} ${move.lan}`)
    position = target
  }
  if (position.opening) throw new Error(`Two names for one position: ${pgn}`)
  position.opening = `${eco} ${name}`
}

// A move can also reach a known position that no listed line reaches this way.
for (const position of positions.values()) {
  for (const move of new Chess(position.fen).moves({ verbose: true })) {
    const target = positions.get(positionKey(move.after))
    if (target) position.moves.set(move.lan, { san: move.san, target })
  }
}

/** Every position from here on. @param {Position} position */
function reachedFrom(position) {
  const reached = new Set([position])
  // A Set also visits what is added to it during the loop.
  for (const { moves } of reached) {
    for (const { target } of moves.values()) reached.add(target)
  }
  return reached
}

/** The fewest moves from the start. @type {Map<Position, number>} */
const depths = new Map([[start, 0]])
for (const [position, depth] of depths) {
  for (const { target } of position.moves.values()) {
    if (!depths.has(target)) depths.set(target, depth + 1)
  }
}

// Some of the added moves only take a piece back, as 4. Bf1 after 3. Bb5 Nb8.
// They lead around to where the line came from, and all its names would then
// count for the retreat.
for (const [position, depth] of depths) {
  for (const [uci, { target }] of position.moves) {
    if (listed.has(`${position.index} ${uci}`)) continue
    if (depths.get(target) > depth) continue
    if (reachedFrom(target).has(position)) position.moves.delete(uci)
  }
}

for (const position of positions.values()) {
  const reached = [...reachedFrom(position)]
  position.lines = reached.filter(({ opening }) => opening).length
}

/**
 * The most named lines first, for moves without games in openings-games.json.
 * @param {Position} position
 */
function sortedMoves({ moves }) {
  return [...moves]
    .map(([uci, move]) => ({ uci, ...move }))
    .sort((a, b) => b.target.lines - a.target.lines || (a.uci < b.uci ? -1 : 1))
}

// One text line per position in every column, because similar text next to each
// other compresses best. `openings.ts` reads this format and describes it.
const keyParts = [...positions.keys()].map((key) => key.split(/[/ ]/))
/** @type {Map<number, number>} */
const parents = new Map()
const moves = []
for (const position of positions.values()) {
  const sorted = sortedMoves(position)
  for (const { target } of sorted) {
    if (target !== start && !parents.has(target.index)) {
      parents.set(target.index, position.index)
    }
  }
  moves.push(
    sorted
      .map(
        ({ uci, san, target }) =>
          `${uci} ${san} ${target.index - position.index}`
      )
      .join(",")
  )
}

const keys = keyParts.map((parts, index) => {
  if (index === start.index) return parts.join("/")
  const parent = parents.get(index)
  if (parent === undefined || parent >= index) {
    throw new Error(`Position ${index} comes before the one that leads to it`)
  }
  return parts
    .map((part, i) => (part === keyParts[parent][i] ? "" : part))
    .join("/")
})

const list = [...positions.values()]
const data = {
  source: `https://github.com/${REPOSITORY}/tree/${COMMIT}`,
  license: "CC0-1.0",
  keys: keys.join("\n"),
  moves: moves.join("\n"),
  openings: list.map(({ opening }) => opening).join("\n"),
}
writeFileSync(OUTPUT, `${JSON.stringify(data, null, 2)}\n`)

console.log(
  `Saved ${list.length} positions and ${rows.length} names to ${OUTPUT}`
)
