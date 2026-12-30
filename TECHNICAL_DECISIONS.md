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

8. Game analysis runs in its own pool of engines
- Why: one shared worker meant that the live view stopped while a game was analysed, and browsing cancelled the analysis. The live engine now has its own worker. A game goes to a pool with one worker per core, less one for the live engine and the page, and at most four, because more mostly costs memory. Positions are independent, so they can finish in any order. The engine is Stockfish 19 lite, single-threaded: threads did not reach a given depth sooner in our measurements and need cross-origin isolation headers, and the full network is a 99 MB download against about 1.9 MB.
- Traceability: PRs #7 and #8.

9. Engine results are cached per position and number of lines
- Why: going back to a position should show its result at once. The key is the FEN without move counters, so the same position reached by another order of moves shares the result. It also holds the number of lines: live analysis asks for three and game analysis for two, and with one slot the board flashed from three lines to two and back. A deeper result is never replaced by a shallower one. The cache keeps 500 positions, drops the least recently used first, and lives in memory only.
- Trade-off: the counters also decide the 50-move rule, which the cache therefore ignores.
- Traceability: PR #9.

10. Game analysis has a node budget, not a time limit
- Why: with 1.5 s per position, depth depended on how busy the computer was. The same game gave accuracies of 88.4 / 72.7 in one run and 97.9 / 84.3 in the next, and moves changed class. Each position now gets 500,000 nodes with a cleared hash, so the result depends only on the position. Two runs then matched exactly, for about 35% more time. Live analysis keeps a depth and time limit (22 or 12 s), because there a quick answer matters more than a repeatable one.
- Traceability: PR #16.

11. Ratings, accuracy and the chart use the chance to win, not pawns
- Why: a pawn and a half means little at +9 and a lot at 0.0. Fixed pawn thresholds called the first a mistake, and a chart in pawns flattened even games. The score goes through the Lichess formula to a chance to win from 0 to 100, and a rating is the number of points lost. The thresholds are in `classification.ts` and in the README. The exact score in pawns stays in the chart tooltip, the card and the engine lines.
- Exception: the engine's own choice is never rated below "best". The scores before and after a move come from two searches, which can disagree in sharp positions, and a drop between them is not the player's mistake. Accuracy still uses the raw scores, as in the Lichess formula.
- Traceability: PRs #11, #12 and #15.

12. Node.js must be `^22.13.0 || >=24.0.0`, and the install enforces it
- Why: on an older Node the install worked and `pnpm dev` then failed with an unclear error, because `@tailwindcss/node` calls `require()` on the ESM-only `magic-string`. `eslint-visitor-keys@5` sets the exact lower limit and excludes 23. `engine-strict=true` in `.npmrc` stops `pnpm install` with a message about the version instead. Node 20 is out: it reached end of life in April 2026. CI runs on 22.
- Traceability: PR #51.

13. A FEN or PGN is checked before it reaches the board or the engine
- Why: `chess.js` accepts positions that Stockfish crashes on, such as one where the side that just moved is in check. Such a FEN, or a PGN that starts from one, is rejected with its own message and the current game stays. Castling rights or an en passant square that the pieces rule out are a smaller fault that does not crash the engine, so the FEN field removes them and says so.
- Known gap: that correction covers the FEN field, not the `[FEN]` header of a PGN or older saved sessions.
- Traceability: PR #53, EMI-347.

14. A saved session is treated as untrusted data
- Why: localStorage can hold a save from an older version or a damaged one, and one wrong field used to blank the page on every refresh. Each field is checked on load. Settings of the wrong shape go back to defaults, analysis of the wrong shape is cleared, and positions come from replaying the moves, never from the saved FEN. The save is dropped, with a notice, only when the game itself cannot be read. The repaired save is written back once. `SESSION_SCHEMA_VERSION` marks a change in what the data means, and older scores are recalculated instead of being shown wrongly.
- Traceability: PRs #57, #59 and #73, EMI-350.

15. Moves without a mouse go through a text field in v1.0
- Why: WCAG 2.1.1 needs a way to play from the keyboard, and decision 7 removed the half-working one. For v1.0 a labelled text field is enough: it is a standard control, takes the notation that players already use, and leaves the arrow keys to stepping through the game. Moving pieces on the board with the keyboard is left for later. Polish piece letters work next to the English ones. A move goes through the same path as a dropped piece, so variations and ratings work the same.
- Not covered: the field does not read the position out to a screen reader.
- Traceability: EMI-357, EMI-359.

16. The whole repository is under the GNU GPL 3.0
- Why: the app serves Stockfish, which is under the GPL 3.0, to every visitor. With one license for everything there is no question whether the app and an engine in a separate worker count as one program. The alternative was a permissive license such as MIT for the app code with the engine marked as GPL, and that would have needed legal advice. The licenses of the other production dependencies (mostly MIT, BSD, ISC and Apache 2.0) allow this.
- How: `LICENSE` holds the full text and every `package.json` says `GPL-3.0-only`. `copy-stockfish.mjs` publishes the engine's `Copying.txt` next to its files. "Help" shows both licenses and links to the source code of the app and of the exact engine version, which is taken from the installed package, so an upgrade changes the link too.
- Cost: anyone may reuse the code, and whoever distributes a changed version must publish its source under the same license.
- On an engine upgrade: check that the `v<version>` tag exists in the Stockfish.js repository.
- Traceability: EMI-360, decided 2026-12-23.

17. The app is hosted on Vercel
- Why: the start page is rendered on the server, because the language depends on the request, so a plain static host would need code changes. Vercel runs the app as it is and gives every pushed branch its own preview address. The free Hobby plan covers a non-commercial project.
- How: the project `checkmate-vision` is linked to the GitHub repository. `main` deploys to production, other branches to previews. Settings kept on Vercel, not in the repository: root directory `apps/web`, framework Next.js, Node.js 22 as in `.nvmrc` and CI, functions in Frankfurt (`fra1`).
- The public address is `checkmate-vision.vercel.app`, kept in `lib/site.ts`. Search engines may index it. A crawler that names no language gets the Polish page. A later move to an own domain changes that file and the README, and games saved in the browser stay at the old address.
- Previews open only after signing in to Vercel, which is the default protection.
- On a Node.js upgrade: change `.nvmrc`, CI and the Vercel project together.
- Traceability: EMI-368 and EMI-361, decided 2026-12-23.

18. Openings come from the Lichess set, as a file built into the repository
- Why: names and known moves have to work without a server and without asking another site. `lichess-org/chess-openings` has 3865 named lines and is CC0, so it fits the GPL 3.0. `scripts/build-openings.mjs` builds the data from a pinned commit, and the same commit always gives the same file. The file is committed, so an install and a deployment do not depend on the network.
- How: the key is the FEN without move counters, so another order of moves finds the same position (7983 in all). Known moves include those that reach a known position in an order that no listed line uses. The set has no games in it, so how often a move is played comes from elsewhere (decision 19).
- Size: the file is 90 KB gzipped, so it is downloaded on first use, like the chart. Each position stores only what differs from one that leads to it, which took the file from about 103 KB to 90 KB. Data that does not fit together is refused as a whole and counts as a failed download.
- On an update: change `COMMIT` in the script, run `pnpm --filter web openings:build` and then `pnpm --filter web openings:games`, and commit both files.
- Traceability: EMI-445, decided 2026-12-29.

19. The popularity of opening moves is counted once and built into the app
- Why: a tile on the openings frame should say how often a move is played, which the number of named lines does not. Asking the Lichess explorer while the app runs would send the player's positions out of the browser, against the privacy boundary in `CONSTRAINTS.md`. The Lichess database is CC0, like the openings set.
- Which games: the first million rated games of November 2026 that are blitz, rapid or classical, with both players at 1800 or more and no bots. Bullet is left out because the clock decides too many of those games, and lower ratings because their openings end sooner. These numbers are constants in `scripts/build-popularity.mjs`, and the file for a month does not change, so the same constants always give the same data.
- How: the script follows each game through the known moves until it leaves them. A game that comes back to a known position later is not counted there. A position needs 100 games before the app shows percentages, and a move needs 100 games before it shows results; below that the app gives only the number of games.
- Size: the counts are 40 KB gzipped and come with the openings on first use. The app builds its table in slices of about 10 ms, because in one go it held a phone with a six times slower processor for 0.4 s.
- Shape: the length of a tile is proportional to the games, with a smallest length so that a rare move can still be read and clicked.
- On an update: change `MONTH`, run `pnpm --filter web openings:games` and commit the file. It has to match `openings-data.json`: the app refuses two files that do not belong together.
- Traceability: EMI-446, decided 2026-12-29.

20. An opening from the search becomes a variation of the loaded game
- Why: a search result must not cost the player a game. Loading the opening as a new game would need a question every time, and the player would lose the comparison with their own moves.
- How: the opening is played from the starting position along the game and leaves it as a variation where the moves differ. On an empty board it is the game itself. A position set up from FEN cannot hold it, so it is replaced, after a question in the same dialog. A variation that the opening replaces can be brought back with "Undo", as after a move on the openings frame.
- Order of moves: the data is a graph of positions without the listed order of moves. The search shows the shortest way to the position, and of those the one played the most.
- Traceability: EMI-447, decided 2026-12-29.

21. Opening training borrows the board and gives the game back
- Why: the training needs the board, the move input, the keyboard and the move list, and all of them work on the one game in the app. A second game next to it would need a second copy of each.
- How: the start of a training keeps a copy of the game and of the view, and the end brings them back, also after switching to "Analysis". The session in the browser keeps saving that copy, so a reload during a training brings back the game and not the training. "New analysis" and an opening from the search end the training too.
- What is right: up to the end of the line only its own move, because the player chose that line. Another known move gets its own message. After the line any known move is right, and the app picks its replies by how often they are played.
- Moves outside the known lines: an engine in its own worker looks at the position before and after the move, 200,000 nodes each, about a second in all. A move rated good or better does not count as a mistake. When the engine does not start, the move counts as one and the message does not call it good.
- The answer stays hidden until the player tries a move or asks for it: the frame, the list, the arrows and the engine lines are covered, and the "Reveal" button is not there.
- Traceability: EMI-448, decided 2026-12-29.

22. The keyboard moves pieces through a grid of its own over the board
- Why: decision 15 left moves on the board for later, and the text field does not read the position out. `react-chessboard` has no such control, and decision 7 removed the half-working one.
- How: an invisible `role="grid"` with 64 named squares lies over the board. It is one Tab stop, and it plays through the same path as a click, so variations, promotion and the opening training work the same. The library board under it is hidden from screen readers, so nothing is read twice.
- Keys: the plain arrows go between the squares, the way they point on the screen, and never step through the game, not even at the edge. Home, End and Shift with an arrow keep their meaning in the game. Enter or Space picks a piece up and puts it down, Escape puts it back.
- Promotion: the picker opened from the keyboard takes the focus, and the square gets it back.
- Touch: the grid lets the pointer through, so the 43 px squares of a 390 px phone are not new touch targets. Fingers and the mouse still use the board below.
- Read out: the picked piece with its squares, the reason a move is refused, and each new move, but only while the focus is on the board.
- The "Type a move" field stays: it is faster for a player who knows the notation.
- Traceability: EMI-363, decided 2026-12-30.
