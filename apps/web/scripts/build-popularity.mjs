// Builds lib/chess/openings-games.json: how often each known move is played on
// Lichess, and with what results. Run it by hand after `pnpm openings:build` or
// after changing MONTH: `pnpm openings:games`. It needs the `zstd` command and
// downloads a few GB. The output depends only on the constants below and on
// openings-data.json, because the file for a month does not change.
import { spawn } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"

const MONTH = "2026-11"
const SOURCE = `https://database.lichess.org/standard/lichess_db_standard_rated_${MONTH}.pgn.zst`
/** Counted games, from the start of the month. */
const GAMES = 1_000_000
/** Both players have at least this rating. */
const MIN_RATING = 1800
/** Bullet is left out: the clock decides too many of those games. */
const SPEEDS = /^\[Event "Rated (Blitz|Rapid|Classical) /
const RESULTS = { "1-0": 0, "1/2-1/2": 1, "0-1": 2 }

const DATA = join(import.meta.dirname, "..", "lib", "chess")
const openings = JSON.parse(
  readFileSync(join(DATA, "openings-data.json"), "utf8")
)

/**
 * @typedef {object} Move
 * @property {number} target
 * @property {[white: number, draws: number, black: number]} results
 */

/** The known moves by SAN, and all games that went on from the position. */
const positions = openings.moves
  .split("\n")
  .map((/** @type {string} */ row, /** @type {number} */ index) => ({
    games: 0,
    /** @type {Map<string, Move>} */
    moves: new Map(
      (row ? row.split(",") : []).map((move) => {
        const [, san, offset] = move.split(" ")
        return [san, { target: index + Number(offset), results: [0, 0, 0] }]
      })
    ),
  }))

/**
 * Follows a game until it leaves the known moves.
 * @param {string} text @param {number} result
 */
function count(text, result) {
  let position = positions[0]
  // Clock times and scores are in braces.
  const plain = text.replace(/\{[^}]*\}/g, "")
  for (const [, token] of plain.matchAll(/([^\s?!]+)[?!]*/g)) {
    if (/^\d+\./.test(token) || token.startsWith("$")) continue
    if (token in RESULTS) return
    position.games++
    const move = position.moves.get(token)
    if (!move) return
    move.results[result]++
    position = positions[move.target]
  }
}

let read = 0
let counted = 0
/** @type {Record<string, string>} */
let tags = {}
let event = ""

/** @param {string} line @returns {boolean} Whether there are enough games. */
function readLine(line) {
  if (line.startsWith("[")) {
    if (line.startsWith("[Event ")) {
      event = line
      tags = {}
    } else {
      const space = line.indexOf(" ")
      tags[line.slice(1, space)] = line.slice(space + 2, -2)
    }
    return false
  }
  if (!line) return false
  read++
  const result = RESULTS[/** @type {keyof RESULTS} */ (tags.Result)]
  if (
    line.startsWith("1. ") &&
    result !== undefined &&
    SPEEDS.test(event) &&
    Number(tags.WhiteElo) >= MIN_RATING &&
    Number(tags.BlackElo) >= MIN_RATING &&
    tags.WhiteTitle !== "BOT" &&
    tags.BlackTitle !== "BOT"
  ) {
    count(line, result)
    counted++
  }
  return counted === GAMES
}

const abort = new AbortController()
const response = await fetch(SOURCE, { signal: abort.signal })
if (!response.ok || !response.body) {
  throw new Error(`${SOURCE}: HTTP ${response.status}`)
}
// The file has many zstd frames, and zlib in Node 22 can drop all but the first.
const zstd = spawn("zstd", ["-dc"], { stdio: ["pipe", "pipe", "inherit"] })
const download = pipeline(
  Readable.fromWeb(/** @type {any} */ (response.body)),
  zstd.stdin
).catch((error) => {
  if (counted < GAMES) throw error
})

let left = ""
zstd.stdout.setEncoding("latin1")
read: for await (const chunk of zstd.stdout) {
  const lines = (left + chunk).split("\n")
  left = lines.pop() ?? ""
  for (const line of lines) if (readLine(line)) break read
}
abort.abort()
zstd.kill()
await download
if (counted < GAMES) throw new Error(`Only ${counted} games in ${SOURCE}`)

// One text line per position and one entry per move, in the order of
// openings-data.json. `openings.ts` reads this format and describes it.
const data = {
  source: SOURCE,
  license: "CC0-1.0",
  openings: openings.source,
  games: GAMES,
  minRating: MIN_RATING,
  positions: positions.map(({ games }) => games).join("\n"),
  moves: positions
    .map(({ moves }) =>
      [...moves.values()]
        .map(({ results }) => (results.some(Boolean) ? results.join(" ") : ""))
        .join(",")
    )
    .join("\n"),
}
const output = join(DATA, "openings-games.json")
writeFileSync(output, `${JSON.stringify(data, null, 2)}\n`)

console.log(`Counted ${counted} of ${read} games, saved to ${output}`)
