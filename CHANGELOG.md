# Changelog

All notable changes to this project will be documented in this file.

The format is inspired by Keep a Changelog, and this project follows semantic versioning.

## [Unreleased]

## [1.1.0] - 2026-12-30

### Added

- The name and ECO code of the opening above the move list, for the game, a variation and a
  position set from FEN. A position without its own name keeps the last one. The best known
  openings have Polish names; the rest, and all variation names, stay in English.
- "Openings" in the toolbar puts a thin frame with the known moves around the board, from
  1024px up. A longer tile means a more popular move. Outside the known lines the frame says
  so and leads back to them.
- Moves on the openings frame can be played with the mouse or the keyboard, and each shows
  the name of its opening first. The "+9" tile leads to the rest of the moves. "Undo" brings
  back a variation that a move from the frame replaced.
- With the engine on, the openings frame numbers its three best moves in the colors of their
  lines, and a dashed tile has its best move outside the known lines. The next move of the
  game or the variation is underlined. In Practice mode all of it is covered until the
  reveal. "Help" explains the marks.
- Each known move has its part of the games from the position, and how those games ended. The
  numbers come from a million Lichess games between players rated 1800 and up, counted once
  and built into the app, so no position leaves the browser.
- Below 1024px an "Openings" tab under the board lists the known moves with the names of
  their openings. A tap plays the move by the same rules as the frame.
- "Find an opening" in the "More options" menu: search by the English name, the Polish name of
  the family or the ECO code, with the most played openings first. The opening goes on the
  board as a variation of the loaded game, so the game stays, and a position set up from FEN
  is replaced only after a question.
- Opening training in Practice mode. The player repeats a line from memory with White or Black
  and the app plays the other side, then on through the known moves. A wrong move is not
  played: the app shows the known one and the player tries again. A good move outside the known
  lines is not a mistake. The game from before comes back at the end, and after a reload.
- Moves on the board with the keyboard. The board is one Tab stop: arrows go between the
  squares, Enter or Space picks up a piece and puts it down, Escape puts it back. A screen
  reader gets the name of each square, the squares a piece can go to and each move played.
- "End of known lines" on the move list, after the last position found in the openings data.
- Data on known openings from the Lichess set: 3865 named lines, found by position. It is
  downloaded when it is first needed. "Help" names the source and its license.
- `/?sample=1` opens the app on the sample game, through the same code as the
  start card button. A saved game or custom position wins over the link and is
  never replaced; a saved empty board does not count as a game.
- "Copy FEN" and "Copy PGN" buttons under the move list. FEN is the position on the board;
  PGN is the whole game with its tags, clock times and the variation.

### Changed

- The board picture is downloaded from the "more options" menu, as "Download board image",
  in place of the "Export" button in the toolbar.
- Captured pieces in the player bars have the color of the side that lost them, and
  repeated pieces share one icon with a count, such as "×2". A tooltip and screen readers
  give the total and the names. On a narrow screen the rating and then the name make room
  for them.
- Playing a move that the variation already has goes on in the variation. Before, it removed
  the moves after it.
- The "Type a move" field is opened from the "more options" menu.
- Below 1024px the Analysis/Practice switch and the "Net/Split" heatmap labels are in the
  "more options" menu too, so the header, the toolbar and the first screen have more room.
  The header says "Practice" while that mode is on. Wider screens keep both on the page.
- The example in the Polish "Type a move" field uses Polish piece letters ("Sf3").
- The browser tab and home-screen icon is the CheckMate Vision king with an
  emerald cross, in place of the default Next.js mark.

### Fixed

- Captured black pieces are readable on the dark theme: they lie on a light plate, in place
  of a thin outline that did not show on iPhones.
- Below 1024px the evaluation chart is only in its "Chart" tab. The toolbar button there
  opened a second copy of it above the tabs.
- With the heatmap on, the "more options" button no longer drops to a second row on phones.
- A promoted pawn is no longer shown as captured. Captures are counted from the moves of
  the game or the variation; only those before a set-up position are still estimated from
  the missing pieces.
- The page scrolls again on phones and other screens narrower than 1024px. The
  panel under the board was cut off and could not be reached.

## [1.0.0] - 2026-12-23

### Added

- The app is online at https://checkmate-vision.vercel.app. Its title and description are
  in Polish or English, and a shared link shows a picture of the board.
- Moves by clicking or tapping: a piece first, then the square. The board shows where the
  piece can go, with a dot on an empty square and a ring on a capture. Another click on
  the piece, a square it cannot go to or Escape puts it down. Dragging works as before.
- The project is under the GNU GPL 3.0 (`LICENSE`). "Help" has a section about the app and
  Stockfish, with their licenses and source code, and the engine's license is served next
  to its files.
- A "Type a move" field next to the board, so a whole game can be played without a
  mouse. Enter plays the move the same way as a dropped piece. Polish piece letters
  (S, G, W, H) work in both languages, and a move that is not legal stays in the field
  with a message.
- An empty board opens on a start card: paste a PGN, load the sample game
  (Kasparov – Topalov, Wijk aan Zee 1999), or set a FEN. The import section
  stays hidden until a game or a custom position is on the board, and the
  empty move list points at that card. Load PGN and the sample button are
  36px with a mouse on a wide screen, and 44px on touch or a narrow screen.

### Fixed

- A move that is the engine's own choice is never rated below "Best". White's c3+ on
  move 33 of the sample game was marked as a blunder although the engine recommends it:
  the searches before and after the move gave different scores.
- An even position is shown as 0.0, not -0.0 or +0.0.
- Accessibility, checked against WCAG 2.2 AA with axe in both themes at 1440 and
  390px. The focus ring has at least 3:1 contrast on every control, also on a field
  with an error, where it did not show at all. Move ratings are readable on the
  selected move, and board coordinates on top of a piece.
- When a button goes away after it is pressed, such as "Load PGN" or "Cancel", the
  keyboard focus stays in the panel instead of going back to the top of the page.
- "Help" has a name, scrolls with the keyboard and fits the window at 200% zoom.
  Screen readers also hear that the game analysis was cancelled or failed.
- A saved game always comes back in standard notation: a move stored as `e2e4`, or a
  mate stored without `#`, is shown as `e4` and `Qxf7#`.
- A FEN with castling rights or an en passant square that the pieces rule out loads
  corrected, and a note under the field says so. Before, the rights stayed, and the
  king could castle without a rook.
- On touch, the FEN field, "Import game", the theme button on a tablet and the moves
  of a side line are at least 44px in both directions. Every phone tab points at a
  panel that exists. With a mouse on a wide screen the page looks the same.
- After an engine crash, stepping quickly through a game loads the engine once.
  Each step used to throw away the engine that was starting and load another.
- A move is rated only from scores of its own positions. A move played while the
  engine was starting could be compared with the score of an older position.
- "Try again" leaves the keyboard focus on the engine panel once the engine is
  back, instead of at the top of the page.
- A move made right after a step, or right after a new game, is played from the
  position on the board. It could be refused, or reported as played and lost.
- A game that ends in a threefold repetition says so above the engine lines,
  unless its PGN gives another result.
- Tab goes straight to the first named button. The pieces on the board are no longer 32
  unnamed buttons for the keyboard and screen readers. Dragging is the same.
- Arrow keys apply each step to the latest position. A fast repeat used to
  rebuild the whole game from the position captured when the handler last
  rendered, so a newer step could be replaced by an older one. Stepping,
  jumping and variation moves now run inside the game reducer, and the result
  is the same object when the position does not change. The keyboard listener
  stays mounted for the life of the page. Holding an arrow still publishes at
  most every 100 ms.
- Holding an arrow no longer loses the last moves. A key that arrived after a
  position was published, but before React had rendered it, counted from the
  older position still on the board, so a slow render could leave the game a
  few moves short. The next key now counts from the published position.
- On a phone, stepping through a game no longer scrolls the page down to the move
  list, which took the board out of view. Only the list follows the move.
- On a phone, the "Moves" tab opens with the current move on the screen.
- The analysis panel scrolls when its content is taller than the screen, so "Import
  game" is not cut off.
- A visible FEN or PGN error follows a language switch. The field keeps the
  message key and translates it when it draws.
- "Set FEN" and "Load PGN" are 44px tall. The primary button hover is an
  opaque mix of the primary colour, so the label stays at least 4.5:1 in both
  themes. `primary` at 80% opacity over the page had fallen to 3.51:1.
- The engine error text sits on the card, without the `bg-destructive/10`
  tint that dropped it under 4.5:1 in the light theme. "Try again" is 44px
  tall.
- When a saved game is dropped because the starting position or the moves
  cannot be read, that start shows a one-time status: the save was damaged,
  and the PGN or FEN has to be loaded again. Repairs of names, the engine
  flag, the timestamp, and the current move stay quiet. The note is kept in
  memory only, so a refresh does not show it again.
- Leaving a checkmate no longer flips the evaluation bar onto the other side.
  A mate score of 0 has no sign, and the bar was resolving it with whoever is
  to move on the board now. That side changes as soon as you step away, one
  render before the old score is cleared, so a bar at 99% for White's mate
  jumped to 1%. The bar then held that flipped fill until the next score
  arrived: a full black bar for about 160 ms when motion is reduced, and a
  short move the wrong way when the fill animates. The score now keeps the
  side to move of the position it was calculated for. The fill stays on the
  mating side, then moves from there to the new evaluation. The same holds
  when Black is the one delivering mate.
- Stepping quickly through a game with the engine on no longer hits React's
  update limit ("Maximum update depth exceeded", error #185). Each arrow key
  committed a discrete update while the board, the move list, or an engine
  line still had a normal update waiting, and after about 50 steps React
  refused the next one. The first arrow applies at once. During a repeat the
  position refreshes at most every 100 ms, and the last position is applied
  when the repeat ends. One keyboard listener on the layout owns that rhythm.
  The board and the move list follow the same commits. Pieces do not animate
  when motion is reduced, and engine lines update as a transition.
- The page shell and the content inside it stay fully visible, with reduced
  motion and without it. Nothing fades in after hydration, and the shell is
  the same node as on the first paint.
- After a game analysis the live view no longer flashes two engine lines and
  then three. Cached results are stored per position and per number of lines,
  so a two-line game analysis does not replace the three live lines.
- When the engine stops responding, the evaluation bar becomes a grey neutral
  bar with "!" in place of the score. A search that never answers `go`, or a
  worker that ignores `stop` for 3 seconds, counts as the engine stopping.
  Changing position hides the previous score and lines at once. The bar fill
  stays where it is, and moves to the middle only after 300 ms without a new
  score. "Try again" or a later position starts a fresh engine, and the bar
  shows a score again once that engine is ready. The existing alert and its
  "Try again" button are unchanged.
- A saved game no longer blanks the page when a move classification, score, or
  player field has the wrong shape, and a bad engine setting or timestamp no
  longer drops the moves. Analysis fields of the wrong shape are cleared, names
  and the result must be text, and a rating must be a finite number or numeric
  text; anything else is cleared instead of being drawn. The repaired session
  is written back once. Each move's position, and the board's fen, side to
  move and game-over flag, come from replaying the moves, so a stored fen
  cannot reach the board or the engine. A move list that is not a list, a move
  that cannot be replayed, or a starting position that is not a FEN is dropped
  and the stored session is removed. A current move that is not a whole number
  from 0 through the last move jumps to the last move.
- A saved session with a corrupt `ui` no longer blanks the page. Fields of the
  wrong type, including `selectedInfluenceSquare` set to a number, object,
  array, or a square that is not on the board, are replaced with their
  defaults and written back. The game and the current move stay. The stored
  session is removed only when the game itself cannot be read.
- Alt + right-click on a heatmap square no longer logs `<circle> attribute r:
Expected length, "undefined"`. The pulse had no starting radius, so the
  animation wrote `undefined` onto the circle. It now starts from a real one.
- A refresh keeps the loaded game and the current move. The end-to-end test
  checks that, and that Alt + right-click logs no circle error.
- A FEN where the side not to move is in check is rejected before it reaches
  the board or the engine. A PGN set up from that position is rejected with its
  own message, and the game already on the board stays, so the engine keeps
  analysing it.
- Reduced motion no longer shifts the page 10px on load or the mobile tab 6px
  as it leaves. Those animations drop the vertical offset, and the flat layout
  rule cancels a translation that was already baked into the first render.
- The evaluation bar placed its score on the losing side. A position the engine
  has not scored yet shows a waiting state instead of 0.0.
- FEN and PGN fields are named for assistive technology (visible label plus a
  format hint), and a validation error is announced again when the same message
  is produced a second time.
- Move-list targets are 24px tall, and 44px on a coarse pointer, so a move can
  be hit without aiming at the text line.
- End-to-end tests run against a production server (`next build && next start`), so a
  cold dev compile no longer drops the first loads. The promotion drag waits until the
  pawn has settled on its square and the board has accepted the drag, then chooses the
  piece on pointer release (the board swallows the click that follows a drag).
- The evaluation bar registers `@property --eval-pct` at the top level, so `next build`
  no longer warns while optimizing CSS.

### Changed

- The README describes the app as it is now, with screenshots, and
  `TECHNICAL_DECISIONS.md` gives the reasons for eight more solutions.
- Vitest 4, happy-dom 21 and newer lint tools, which close every `pnpm audit` finding.
  All of them were in development tools; `pnpm audit --prod` was clean before.
- CI uses action versions that run on Node 24.
- The engine files (about 1.9 MB) download in the background once the page has loaded
  and the browser is idle, so the first score comes quickly on a slow connection too.
  The engine itself still starts only when it is turned on, and nothing is downloaded
  early when the browser is set to save data.
- The chart and the heatmap are downloaded when they are first opened, which takes
  about 104 KB (gzip) of JavaScript off the first visit. If a download fails, a message
  with "Try again" takes the place of the missing part and the board keeps working.
- Phone layout: the navigation is centered under the board with the toolbar in its own
  row, the tabs are 48px tall, and the move list is only in the "Moves" tab, without a
  second heading. The evaluation bar stands 4px away from the rank digits. The layout
  from 1024px up is the same.
- The "This move" card says in one sentence what the move cost and what was better,
  under a visible title, and "Show Rb3+ as a variation" names the move it plays. The
  accuracy summary and the card stand above the engine lines, and each move count has
  a caption in the right plural form, which is also its accessible name. Counts are at
  least 24px tall with a mouse and 44px on touch or a narrow screen.
- Analysis and Practice replace the Guess button. Practice hides the
  evaluation, arrows and lines until Reveal, which then reads Hide. Analyze
  game is the filled primary action: with nothing loaded it stays disabled
  and says to load a game first; while it runs it shows the count, a stop
  control and the progress bar; after it finishes it reads Analyze again.
  Stopping leaves the cancelled note, and a failure still shows the engine
  error. Completing the run is announced once, not on every position. On a
  narrow screen the title, theme and mode switch share one row,
  at most 56px tall, above the board and the start card.
- Move navigation sits centered under the board. Each of the four controls is
  44×44px, with the mouse and with touch. From the large breakpoint the
  toolbar is a separate row on the right, under the board: Heatmap, Arrows,
  Chart, Export and Flip show a 12px label under the icon, and a pressed
  control keeps the secondary background with a semibold label. "New" is now
  "More options". "New analysis" asks before it clears a game or a position
  other than the starting one, and focus returns to "More options". The
  confirm label is a darker red so it stays at least 4.5:1 on the tinted
  button. The menu and the dialog fade in; reduced motion drops that fade's
  movement.
- Browsing a game reads the position stored on the move instead of replaying
  every earlier move. One arrow key is one update: the engine score clears in
  that same update. Move-list buttons that did not change stay as they are.
- The game state and the saved session no longer hold a PGN copy or a
  game-over flag. Nothing read them, and both could be out of date. Sessions
  saved earlier still open.
- Live analysis runs through the same engine driver as game analysis.
- Node.js must be `^22.13.0 || >=24.0.0` (22 LTS; `.nvmrc` is `22`). Node 20
  is out: it reached end of life in April 2026, and CI does not test it.
  `engine-strict=true` makes `pnpm install` exit with an engines error on Node
  20, on 22.0–22.12, and on 23. 22.12 is too old for
  `eslint-visitor-keys@5` (`^22.13.0`). The install stops before
  `@tailwindcss/node` can `require()` the ESM-only `magic-string` package and
  fail the dev build.
- The evaluation bar uses a 12px score at the end of the side that is ahead,
  with a border so the light segment stays visible, and plain tracks when the
  engine is off or guess mode hides the score.
- Board squares and coordinates follow the theme. In the light theme the
  coordinates are dark brown on both square colours; both themes meet WCAG AA.
- The analysis panel is headed "CheckMate Vision".
- The page background keeps the green glow at the top and no longer paints a
  gray patch in the corner.
- Motion follows `prefers-reduced-motion`: the heatmap pulse, piece movement,
  evaluation-bar fill and smooth list scrolling stop, and CSS animations
  collapse.
- Helper text and positive/negative engine scores meet WCAG AA on the muted
  tiles in both themes. Move-class names and symbols use darker text colours in
  the light theme; the badge on the board keeps its fill and draws a dark symbol.
- Body copy (engine lines, the move list, help text, validation errors) is 14px
  and labels stay at least 12px. PGN and FEN fields use the 16px field size below
  the `md` breakpoint, so iOS does not zoom the page when they are focused.
- Next.js 16.4.6 and the other dependencies, each within its current major. `shadcn`
  (the CLI) is a dev dependency, so `pnpm audit --prod` no longer walks its tree.

### Removed

- Unused `sonner` and `jsdom`. Nothing imported the first, and the tests run on
  `happy-dom`.
- Unused `zod` from the UI package, left over from the shadcn template. Nothing in the
  apps or packages imported it, so production dependencies no longer include the
  vulnerable 3.25.76 release.

### Added

- Check your own move: with the engine on, moves played in a variation are classified
  like the game's (symbol in the variation, badge on the board, "This move" card with
  the engine's choice). In guess mode the verdict appears after "Reveal"; with the
  engine off the card says to turn it on.
- Key moments: the move counts in the game summary jump to the next such move of that
  player, Shift + ← / → jump to the previous / next error (?!, ?, ??), and the help
  popover lists the keyboard shortcuts.
- "This move" card in the analysis panel for an analysed move: its class, evaluation
  before and after, the win chance it cost and the engine's best move, which can be
  played out as a variation. Game analysis now stores the best move with each move.
- Evaluations in the engine lines, chart tooltip and move card carry their sign (+1.5,
  -0.8, M+3); the chart tooltip used to show only the magnitude.
- Variations: a move played mid-game no longer deletes the rest of the game. A different
  move starts a side line shown under the move it replaces (the game's own move just
  steps forward); arrows and keys walk the variation, with buttons to return to the game
  or delete it. One variation is kept at a time.
- The board highlights the last move played, and an analysed move shows its class
  (!!, !, ?!, ?, ??) in the corner of its target square.
- Promotion piece picker (queen, rook, bishop, knight) instead of automatic queening.
- PGN import of games set up from a FEN, with player names, ratings, result and
  `[%clk]` clocks; move numbering follows the initial position.
- Player bars with names, ratings, clocks, captured pieces and material lead.
- Accessible names for navigation buttons and classified moves.
- CI workflow (typecheck, lint, test, build, e2e).
- Game analysis runs in its own pool of engines (cores - 1, at most 4) next to the
  live engine, and classifies each move as soon as both of its positions are done.
- Engine results are cached per position: revisiting a position, or browsing an
  analysed game, shows its lines at once instead of searching again.
- Engine load and crash errors are shown in the analysis panel with a retry button.
- "Inaccuracy" (`?!`) move class.
- Game summary after a full analysis: accuracy per player (Lichess' formula) and the
  number of brilliant, great, inaccurate, mistaken and blundered moves.

### Fixed

- Polish texts had no diacritics because the font was loaded without its `latin-ext`
  subset; the Polish dictionary is now written properly (and uses Lichess' terms:
  niedokładność / błąd / gruby błąd).
- Evaluation chart: the y-axis labels were clipped, the line was light gray on white and
  the ±10 pawn scale flattened balanced games. It now plots White's win chance (the
  midline is an equal game), with a theme-aware line, green/red fill split exactly at
  the midline and one x-axis tick per full move.
- Guess mode showed the game summary (accuracy and move counts); it is hidden now.
- The heatmap help said a right-click shows the pieces influencing a square; it takes
  Alt + right-click.
- A finished game shows "Checkmate – game over" or "Stalemate – draw" instead of
  "No analysis"; the idle "Batch analysis inactive 0%" bar is gone (progress appears
  once a game analysis starts); board coordinates are bolder and higher-contrast.
- Engine scores were read from the side-to-move perspective as if they were White's:
  the eval bar, engine lines and move classification were inverted with Black to move.
- Move classification on a shared cp/mate scale (forced mates are no longer penalised).
- The engine hung after reaching a checkmate or stalemate position.
- Multi-PV never worked (`go ... multipv` is not valid UCI); three lines are now shown.
- Stockfish's default contempt biased evaluations by ~0.7 pawns per ply; it is now off.
- Game analysis overwrote the live engine view and left it stale afterwards.
- Engine results arriving back to back could drop a move's classification.
- Eval bar taller than the board; player bars detached from the board; player bars not
  swapped on a flipped board; hard-coded `10:00` clocks.
- Low-contrast move classification colours in the move list.
- Conditional hook call in the heatmap legend and other lint warnings.
- On phones and tablets the analysis panel was cut off below the screen; the page now
  scrolls there, and the toolbar wraps instead of overflowing.

### Changed

- Three columns from 1280 px: a "Game" panel left of the board holds the evaluation chart
  and the full move list, so opening the chart no longer shrinks the board (at 1440×900
  the board is 744 px with the chart open, 596 px before). The navigation and toolbar
  row spans the board's width; side panels widen from 1800 px.
- Each engine line in the analysis panel has a bar in its arrow's colour (green best,
  blue second, orange third), and the help popover explains the arrows.
- Engine arrows are drawn as one filled shape each, with a head sized to the board (it
  was a thin line with a tiny marker head whose overlap doubled the opacity). Knight
  moves get an L-shaped arrow; the best line is bolder and drawn on top.
- First visit is calmer: the heatmap starts off, and the import section (PGN/FEN) is open
  while no game is loaded, with a hint in the empty move list. The engine still starts
  off, so a position can be worked out before looking at its evaluation.
- The always-visible legend column is gone (the board gets its width back); the same
  help is in a "?" popover in the toolbar. The control counts of the square picked with
  Alt + right-click are shown over the board.
- Toolbar icons have tooltips, accessible names and pressed states; the heatmap mode
  reads "Netto/Osobno" ("Net/Split"). The theme switch sits in the analysis
  panel header and the language in the "…" menu under the board; the theme no longer needs the hidden D shortcut.
- Moves are classified by the loss of win chance (Lichess' model) instead of raw
  centipawns, so the same loss weighs less in a decided position; thresholds 2 / 5 / 10 /
  20 points for best, good, inaccuracy and mistake. The opening leniency is gone.
- "Great" now means the engine's only move: the second best would have lost at least
  10 points and turned a win into a draw or a draw into a loss (it was measured on the
  opponent's replies before).
- "Brilliant" now detects real sacrifices (a piece or the exchange left to be taken),
  played without loss; before, it compared the mover's own material and never fired.
- Session schema v3: classifications saved by v2 are dropped on load (scores are kept).
- Session schema v2: analysis saved by earlier versions is discarded on load (the game is
  kept).
- Stockfish 19 (lite NNUE, single-threaded, ~2 MB) replaces Stockfish 10: about 3-4x
  faster to the same depth. The engine files are copied from the `stockfish` package
  on install instead of being committed, and served with long-lived cache headers.
- Live analysis searches depth 22 (at most 12 s) with three lines. Game analysis
  searches 500k nodes per position on a cleared hash, with two lines: the same game now
  always gets the same classifications and accuracies (with a time limit and a shared
  hash, accuracies of one game differed by 10+ points between runs). A game takes
  about a third longer than before.
- Live analysis pauses while the tab is hidden.
- ESLint ignores the vendored Stockfish build in `public/`.

## [0.9.0] - 2026-04-08

Never released: there is no tag, and this entry was first written as 1.0.0.

### Added

- Critical QA tests for game state transitions in GameContext.
- UI reducer tests for toggle, restore, and reset behavior.
- Navigation controls tests for keyboard and button interactions.
- Playwright smoke scaffolding for key user flows.
- Release readiness documents: checklist, constraints, and technical decisions.

### Changed

- Vitest configuration now supports tsx tests in a browser-like environment.
- Workspace scripts include release gate commands.

### Known constraints

- No multiplayer support in v1.
- No cloud storage in v1 (localStorage only).
