// Plain JavaScript, because `scripts/build-openings.mjs` uses it too. The data
// file and the app must agree on the key of a position.

/**
 * What makes two positions the same: the pieces, the side to move, castling
 * rights and the en passant square. The move counters are left out.
 *
 * @param {string} fen
 * @returns {string}
 */
export function positionKey(fen) {
  return fen.split(" ", 4).join(" ")
}
