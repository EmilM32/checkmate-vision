import { Chess, type Square } from "chess.js"

type ValidationSuccess = { ok: true }
type ValidationError = { ok: false; error: string }

export type ValidationResult = ValidationSuccess | ValidationError

export type ParsedMove = {
  san: string
  fen: string
  // Mover's remaining clock time in seconds, from a `[%clk h:mm:ss]` comment.
  clock: number | null
}

export type GameMeta = {
  white: string | null
  black: string | null
  whiteElo: string | null
  blackElo: string | null
  result: string | null
  // Not shown in the app; kept for the copied PGN.
  event?: string
  site?: string
  date?: string
  round?: string
}

export const EMPTY_GAME_META: GameMeta = {
  white: null,
  black: null,
  whiteElo: null,
  blackElo: null,
  result: null,
}

export type ParsedGame = {
  initialFen: string
  finalFen: string
  pgn: string
  moves: ParsedMove[]
  meta: GameMeta
}

type ParseResultSuccess = { ok: true; data: ParsedGame }
type ParseResultError = { ok: false; error: string }

export type ParsePgnResult = ParseResultSuccess | ParseResultError

function normalizeInput(input: string): string {
  return input.trim()
}

// chess.js accepts a FEN whose king is in check when it is not that side's
// turn, and Stockfish crashes on it. isCheck() only looks at the side to
// move, so test whether the other king is attacked.
function sideNotToMoveIsInCheck(chess: Chess): boolean {
  const sideToMove = chess.turn()
  const idle = sideToMove === "w" ? "b" : "w"
  const [king] = chess.findPiece({ type: "k", color: idle })
  return king !== undefined && chess.isAttacked(king, sideToMove)
}

export function validateFen(fen: string): ValidationResult {
  const normalizedFen = normalizeInput(fen)
  if (!normalizedFen) {
    return { ok: false, error: "errors.fenEmpty" }
  }

  try {
    const chess = new Chess()
    chess.load(normalizedFen)
    if (sideNotToMoveIsInCheck(chess)) {
      return { ok: false, error: "errors.fenSideNotToMoveInCheck" }
    }
    return { ok: true }
  } catch {
    return { ok: false, error: "errors.fenInvalid" }
  }
}

const CASTLING_HOMES = {
  K: { color: "w", king: "e1", rook: "h1" },
  Q: { color: "w", king: "e1", rook: "a1" },
  k: { color: "b", king: "e8", rook: "h8" },
  q: { color: "b", king: "e8", rook: "a8" },
} as const

function hasCastlingPieces(chess: Chess, right: string): boolean {
  const home = CASTLING_HOMES[right as keyof typeof CASTLING_HOMES]
  const king = chess.get(home.king)
  const rook = chess.get(home.rook)
  return (
    king?.type === "k" &&
    king.color === home.color &&
    rook?.type === "r" &&
    rook.color === home.color
  )
}

// The pawn that just moved two squares stands past the target, and both the
// target and the square it came from are empty.
function isEnPassantTarget(chess: Chess, target: string): boolean {
  const file = target[0]!
  const [rank, pawnRank, fromRank] =
    chess.turn() === "w" ? ["6", "5", "7"] : ["3", "4", "2"]
  if (target[1] !== rank) return false
  const pawn = chess.get(`${file}${pawnRank}` as Square)
  return (
    pawn?.type === "p" &&
    pawn.color !== chess.turn() &&
    !chess.get(target as Square) &&
    !chess.get(`${file}${fromRank}` as Square)
  )
}

/**
 * Drops castling rights and an en passant square the pieces rule out; with
 * such rights chess.js would castle without a rook. A FEN that is broken in
 * any other way comes back as it was, for `validateFen` to reject.
 */
export function correctFen(input: string): { fen: string; corrected: boolean } {
  const unchanged = { fen: normalizeInput(input), corrected: false }
  const [placement, turn, castling, enPassant, ...counters] =
    unchanged.fen.split(/\s+/)

  try {
    const chess = new Chess(`${placement} ${turn} - - 0 1`)

    const rights = /^[KQkq]+$/.test(castling ?? "")
      ? [...castling!].filter((right) => hasCastlingPieces(chess, right))
      : null
    const dropsRights = rights !== null && rights.length < castling!.length
    const dropsEnPassant =
      /^[a-h][36]$/.test(enPassant ?? "") &&
      !isEnPassantTarget(chess, enPassant!)
    if (!dropsRights && !dropsEnPassant) return unchanged

    chess.load(
      [
        placement,
        turn,
        dropsRights ? rights.join("") || "-" : castling,
        dropsEnPassant ? "-" : enPassant,
        ...counters,
      ]
        .filter((field) => field !== undefined)
        .join(" ")
    )
    return { fen: chess.fen(), corrected: true }
  } catch {
    return unchanged
  }
}

export function validatePgn(pgn: string): ValidationResult {
  const normalizedPgn = normalizeInput(pgn)
  if (!normalizedPgn) {
    return { ok: false, error: "errors.pgnEmpty" }
  }

  try {
    const chess = new Chess()
    chess.loadPgn(normalizedPgn)
    const history = chess.history({ verbose: true })
    // A [SetUp]/[FEN] game can start from a position chess.js accepts and
    // Stockfish crashes on. That start is the first move's `before`, or the
    // loaded position when the movetext is empty.
    const startFen = history[0]?.before ?? chess.fen()
    const start = new Chess()
    start.load(startFen)
    if (sideNotToMoveIsInCheck(start)) {
      return { ok: false, error: "errors.pgnSideNotToMoveInCheck" }
    }
    if (history.length === 0) {
      return { ok: false, error: "errors.pgnNoMoves" }
    }
    return { ok: true }
  } catch {
    return { ok: false, error: "errors.pgnInvalid" }
  }
}

const CLOCK_RE = /\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/

export function parseClockComment(comment: string | undefined): number | null {
  if (!comment) return null
  const match = CLOCK_RE.exec(comment)
  if (!match) return null

  const [, hours, minutes, seconds] = match
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)
}

// PGN uses "?" (and variants such as "????.??.??") for unknown tag values.
function headerValue(headers: Record<string, string>, key: string) {
  const value = headers[key]?.trim()
  if (!value || /^[?.-]+$/.test(value)) return null
  return value
}

function readGameMeta(headers: Record<string, string>): GameMeta {
  const result = headerValue(headers, "Result")

  return {
    white: headerValue(headers, "White"),
    black: headerValue(headers, "Black"),
    whiteElo: headerValue(headers, "WhiteElo"),
    blackElo: headerValue(headers, "BlackElo"),
    result: result === "*" ? null : result,
    event: headerValue(headers, "Event") ?? undefined,
    site: headerValue(headers, "Site") ?? undefined,
    date: headerValue(headers, "Date") ?? undefined,
    round: headerValue(headers, "Round") ?? undefined,
  }
}

export function parsePgn(pgn: string): ParsePgnResult {
  const validation = validatePgn(pgn)
  if (!validation.ok) {
    return validation
  }

  try {
    const chess = new Chess()
    chess.loadPgn(normalizeInput(pgn))

    const history = chess.history({ verbose: true })
    const commentsByFen = new Map(
      chess.getComments().map(({ fen, comment }) => [fen, comment])
    )

    return {
      ok: true,
      data: {
        // Games may start from a custom position ([SetUp "1"] / [FEN]).
        initialFen: history[0]!.before,
        finalFen: chess.fen(),
        pgn: chess.pgn(),
        moves: history.map((move) => ({
          san: move.san,
          fen: move.after,
          clock: parseClockComment(commentsByFen.get(move.after)),
        })),
        meta: readGameMeta(chess.getHeaders()),
      },
    }
  } catch {
    return { ok: false, error: "errors.pgnParseFailed" }
  }
}
