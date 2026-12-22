# Technical Decisions for v1

## Decision Log

1. Context + useReducer architecture
- Why: keeps state transitions explicit and testable.
- Traceability: spec sections 1-3.

2. In-browser Stockfish worker
- Why: no backend dependency, lower operational complexity.
- Traceability: PRD 3.4 and spec sections 3-4.

3. localStorage persistence with schema versioning
- Why: explicit v1 scope excludes cloud storage.
- Traceability: PRD 3.4 and spec sections 9-10.

4. Smoke E2E with Playwright
- Why: verify critical user flows beyond unit tests.
- Traceability: AI-10 quality gate.

5. Guardrail documentation in release artifacts
- Why: preserve explicit scope boundaries and prevent scope drift.
- Traceability: PRD 3.4 and section 7.

6. Navigation is a reducer step, and the shown position comes from the move's FEN
- Why: arrow keys dispatched a full game snapshot taken from the closure in `goToMove` (`SET_STATE` via `stepForward` and the key listener). A fast repeat could overwrite a newer step, and each step replayed the game in chess.js and rebuilt PGN, which showed up as three commits (the game, then `ENGINE_NEW_POSITION` in a layout effect, then `ENGINE_CONCEAL_ANALYSIS` in an effect). `GO_TO_MOVE`, `STEP` and `STEP_VARIATION` now run on the current reducer state and return the same object when the index does not change. The board FEN is the one stored on `MoveEntry` (one position load for checkmate, stalemate, material and the fifty-move clock; threefold repetition is not in the FEN, so browsing does not report it). PGN of the main line is built inside the existing debounced session save, not on each step. The engine score is cleared while rendering that step, so the arrow is one commit. The 100 ms keyboard throttle stays on purpose: it limits how often a key repeat is published, which keeps a held arrow away from React's update limit (error #185). A key counts from the last published position until the board has rendered it, because the state seen by the listener is one render behind.
- Traceability: issues #67 and #35, EMI-348.
