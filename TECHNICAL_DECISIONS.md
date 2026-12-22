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
- Why: arrow keys dispatched a full game snapshot taken from the closure in `goToMove` (`SET_STATE` via `stepForward` and the key listener). A fast repeat could overwrite a newer step, and each step replayed the game in chess.js and rebuilt PGN, which showed up as three commits (the game, then `ENGINE_NEW_POSITION` in a layout effect, then `ENGINE_CONCEAL_ANALYSIS` in an effect). `GO_TO_MOVE`, `STEP` and `STEP_VARIATION` now run on the current reducer state and return the same object when the index does not change. The board FEN is the one stored on `MoveEntry` (no chess.js on a step). Threefold repetition is not in one FEN, so `isDrawnByRepetition` compares the FENs stored on the line, only when its last position is shown. Every change goes through one `apply` in `GameProvider`, which moves `stateRef` before React renders, so a move in the same turn as a step starts from the new position. The board passes the FEN it shows, and a move meant for an older position is refused. The engine score is cleared while rendering that step, so the arrow is one commit. The 100 ms keyboard throttle stays on purpose: it limits how often a key repeat is published, which keeps a held arrow away from React's update limit (error #185). A key counts from the last published position until the board has rendered it, because the state seen by the listener is one render behind.
- Traceability: issues #67 and #35, EMI-348, EMI-351.

7. `react-chessboard` is patched with pnpm (`patches/`)
- Why: the library gives every piece `role="button"` and `tabindex="0"` without a name, and has no option for it (checked up to 5.12.4). That is 32 tab stops before the first control and an axe `aria-command-name` violation. The patch drops those attributes from one function, `Draggable`. It also ends the half-working keyboard drag (Space, then arrows in 25px steps), where the side arrows moved through the game at the same time. The patch is tied to version 5.12.1: on an update, check whether the library has an option, or make the patch again.
- Traceability: EMI-357. Moves without a mouse: EMI-359.
