# CheckMate Vision

CheckMate Vision is a browser-based chess analysis app focused on visual learning.
Instead of only showing raw engine text, it explains positions through interactive board
overlays, evaluation views, move navigation, and game-history analysis.

**Use it at [checkmate-vision.vercel.app](https://checkmate-vision.vercel.app)**, in Polish
or English, without an account.

The app runs Stockfish (WASM) in the browser worker layer, so core analysis does not
require a backend.

![CheckMate Vision on a computer: move list and evaluation chart, the board with engine arrows inside a frame of known opening moves, and the analysis panel](docs/images/desktop.png)

<img src="docs/images/phone.png" alt="CheckMate Vision on a phone: the board with navigation, toolbar and tabs below it, and the list of known opening moves" width="280">

## Table of Contents

1. [What This App Is](#what-this-app-is)
2. [How It Works](#how-it-works)
3. [Core Features](#core-features)
4. [Tech Stack and Architecture](#tech-stack-and-architecture)
5. [Repository Structure](#repository-structure)
6. [Quick Start](#quick-start)
7. [Development Commands](#development-commands)
8. [Testing and Release Quality Gate](#testing-and-release-quality-gate)
9. [v1 Scope Constraints](#v1-scope-constraints)
10. [Project Documentation](#project-documentation)
11. [License](#license)

## What This App Is

CheckMate Vision is designed for players who want to understand why moves are good or bad,
not just what the best move is.

Product goals:
- Education through visual explanation (board control, candidate lines, eval trend).
- Performance through in-browser Stockfish worker execution.
- Smooth UX with responsive layout and modern interaction patterns.

## How It Works

High-level flow:

1. You input or reach a position (play moves, paste FEN, or load PGN).
2. Game state updates through context reducers.
3. Engine layer sends UCI commands to Stockfish in a Web Worker.
4. Streaming engine output is parsed into eval, depth, NPS, best move, and PV lines.
5. UI components render analysis views (evaluation bar, move list, chart, overlays).
6. "Analyze game" runs separately, in its own pool of up to four workers.

The architecture follows three state layers:
- `GameProvider`: board state, history, FEN/PGN lifecycle.
- `EngineProvider`: Stockfish analysis state and parsed output.
- `UIProvider`: display toggles and layout preferences.

## Core Features

Loading a game:
- An empty board opens on a start card: paste a PGN, load the sample game
  (Kasparov – Topalov, 1999) or set a FEN.
- A link with `/?sample=1` opens the sample game right away. A saved game takes
  precedence over the link.
- PGN import reads games set up from a FEN (`[SetUp]`/`[FEN]`), player names, ratings,
  the result and `[%clk]` clock comments.
- A FEN or PGN the engine could not analyse is rejected with a message, and the position
  on the board stays.

Playing and browsing:
- Play moves by clicking or tapping a piece and then a square, by dragging a piece, or in
  the "Type a move" field (`Nf3`, `O-O`, `e8=Q`), opened from the "more options" menu.
- With the keyboard: Tab to the board, arrows between the squares, Enter or Space to pick up a
  piece and to put it down, Escape to put it back. A screen reader names the squares, says
  where the piece can go and reads out each move.
- A move played in the middle of a game opens a variation, so the game itself is never
  overwritten. "Back to the game" returns to it. One variation is kept at a time.
- Player bars show names, ratings, clocks, the number of captured pieces of each kind
  and the material lead.

Openings:
- The name and ECO code of the opening above the move list. Positions are compared, not the
  order of moves, so transpositions are recognized too.
- "Openings" in the toolbar shows the known moves on a thin frame around the board, from
  1024px up. The length of a tile follows how often the move is played on Lichess. Point at
  a tile to see the name of the opening, its part of the games and their results, click it
  to play the move. With the keyboard: Tab to the frame, arrows between the moves, Enter to play.
- With the engine on, its three best moves have their number and color on the tiles. Its
  best move outside the known lines has a dashed tile of its own. The next move of the game
  is underlined.
- On a smaller screen the "Openings" tab under the board has the same moves as a list, with
  a bar in place of the length of the tile.
- In the middle of a game one of these moves starts a variation and the game stays as it
  was. When it takes the place of an earlier variation, "Undo" above the board brings that
  one back.
- "Find an opening" in the menu searches by the English name, the Polish name of the family or
  the ECO code, and plays the moves on the board. A game that is loaded stays: the opening
  becomes its variation. A position set up from FEN is replaced only after you agree.
- Opening training in Practice mode: choose an opening, or take the line on the board, and play
  it from memory with White or Black. The app plays the other side. After a wrong move it shows
  the known one and lets you try again, and says when your move was good but outside the known
  lines. Your own game comes back when the training ends.
- "End of known lines" on the move list shows where the game leaves the named openings. It
  says nothing about the quality of the next move.

Analysis:
- Live Stockfish analysis of the position: evaluation bar, three best lines and an arrow
  for the first move of each. Scores are always from White's perspective.
- "Analyze game" rates every move and gives each player an accuracy from 0 to 100.
- The "This move" card says in one sentence what the move cost and what was better, and
  can show the better move as a variation.
- Key moments: click a count in the game summary to jump to the next such move, or press
  Shift + ← / → for the previous or next error.
- Evaluation chart on the chance to win, and a board-control heatmap that can trace which
  pieces attack a square.

Move ratings, by how much of the chance to win the move gave away:

| Rating | Symbol | Meaning |
| --- | --- | --- |
| Brilliant | `!!` | A sacrifice that costs at most 2 points and leaves the player at least equal |
| Great | `!` | The engine's choice, when the second-best move would have changed the expected result |
| Best | | At most 2 points lost, or the engine's own choice |
| Good | | At most 5 points lost |
| Inaccuracy | `?!` | At most 10 points lost |
| Mistake | `?` | At most 20 points lost |
| Blunder | `??` | More than 20 points lost |

Practice mode:
- Hides the evaluation, arrows and lines, so you can look for the move first.
- With the engine on, play your own move in the game and press "Reveal": the move is rated
  like the moves of the game, next to the engine's choice.
- On a phone the mode is switched in the "more options" menu.

Also:
- The game, the variation and the settings survive a refresh (localStorage).
- Copy the shown position as FEN or the whole game as PGN, under the move list.
- Download the board as a PNG picture from the "more options" menu.
- Polish and English interface, light and dark theme, phone and desktop layouts.

## Tech Stack and Architecture

Current repository implementation:
- Framework: Next.js 16 (App Router) + React 19.
- Language: TypeScript.
- Monorepo tooling: pnpm workspaces + Turbo.
- Chess logic: `chess.js`.
- Board UI: `react-chessboard`.
- Engine: Stockfish 19 lite, single-threaded (`stockfish` package, WASM), in Web Workers.
- Charts: `recharts`.
- Motion: `framer-motion`.
- UI system: shared `@workspace/ui` package (shadcn-style component setup).

## Repository Structure

```text
apps/
	web/                 # Main Next.js app
packages/
	ui/                  # Shared UI components
	eslint-config/       # Shared ESLint configuration
	typescript-config/   # Shared TypeScript configuration
docs/images/           # Screenshots used in this file
patches/               # pnpm patch for react-chessboard
```

## Quick Start

Prerequisites:
- Node.js 22.13 or 24+
- pnpm 9.15.9+

From repository root:

```bash
pnpm install
pnpm dev
```

This starts workspace development (Turbo), including the web app.

To run only the web app:

```bash
pnpm --filter web dev
```

Production build and run:

```bash
pnpm build
pnpm --filter web start
```

## Development Commands

Root-level commands:

```bash
pnpm dev
pnpm build
pnpm test
pnpm lint
pnpm format
pnpm typecheck
pnpm release:check
```

Web app commands:

```bash
pnpm --filter web dev
pnpm --filter web build
pnpm --filter web start
pnpm --filter web test
pnpm --filter web test:watch
pnpm --filter web test:e2e
pnpm --filter web test:e2e:headed
pnpm --filter web lint
pnpm --filter web typecheck
```

### Stockfish Asset Setup

The web package includes a `postinstall` script that copies Stockfish WASM assets and the
engine's license into `apps/web/public/stockfish`, so the engine can be loaded at runtime in the browser.

### Openings Data

`apps/web/lib/chess/openings-data.json` holds the named openings and the moves between their
positions. It is built from a pinned version of
[lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) and kept in the
repository, so an install does not download it. To move to a newer version, change `COMMIT`
in `apps/web/scripts/build-openings.mjs` and run:

```bash
pnpm --filter web openings:build
pnpm --filter web openings:games
```

The second command counts how often each move is played and how those games end, and saves it
to `apps/web/lib/chess/openings-games.json`. It reads the first million games of one month
that are blitz, rapid or classical, between players rated 1800 and up and without bots, from
the [Lichess database](https://database.lichess.org/). It needs the `zstd` command, downloads
a few gigabytes and keeps none of the games. The month is `MONTH` in
`apps/web/scripts/build-popularity.mjs`. The app itself never asks Lichess about a position.

## Testing and Release Quality Gate

Run the full release gate from repository root:

```bash
pnpm release:check
```

Run smoke E2E checks for the web app:

```bash
pnpm --filter web test:e2e
```

Release readiness is tracked in `RELEASE_CHECKLIST.md` and includes:
- Type checking
- Linting
- Unit/integration tests
- Build validation
- E2E smoke scenarios

## v1 Scope Constraints

Explicitly out of scope for v1:
- Multiplayer gameplay
- Cloud storage

Persistence and privacy boundaries for v1:
- Session persistence is localStorage-only.
- Core engine analysis is local in-browser (worker-based).

## Project Documentation

- `CONSTRAINTS.md`: explicit scope boundaries for v1.
- `TECHNICAL_DECISIONS.md`: architecture and implementation rationale.
- `RELEASE_CHECKLIST.md`: release validation gates.
- `CHANGELOG.md`: change history and release entries.
- `apps/web/RELEASE_NOTES.md`: web-app release summary.
- `.github/workflows/ci.yml`: CI (typecheck, lint, test, build, e2e) on pull requests and `main`.

Product requirements and design notes (`.docs/`) are kept locally and are not part of the
repository.

## License

Copyright © 2026 EmilM32

CheckMate Vision is free software: you can use, change and share it under the terms of the
GNU General Public License, version 3. It comes without any warranty. The full text is in
[`LICENSE`](LICENSE).

The app includes [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19.0.1, a build of
the [Stockfish](https://github.com/official-stockfish/Stockfish) engine for the browser,
also under the GPL 3.0. Its license is served next to the engine files, and "Help" in the
app links to it and to the
[source code of that version](https://github.com/nmrugg/stockfish.js/tree/v19.0.1).

Opening names and lines come from
[lichess-org/chess-openings](https://github.com/lichess-org/chess-openings), and the numbers
of games from the [Lichess database](https://database.lichess.org/). Both are released under
the [CC0 Public Domain Dedication](https://creativecommons.org/publicdomain/zero/1.0/).
