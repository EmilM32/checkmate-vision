# Release checklist v1.0.0

A ticked item was checked on the code of this release.

## Quality gate

- [x] `pnpm release:check` (typecheck, lint, test, build)
- [x] `pnpm --filter web test:e2e`

## Critical validation

- [x] Parser, reducer, classification and navigation tests pass.
- [x] End-to-end tests pass for FEN, PGN, navigation and a saved game.
- [ ] No open bugs of urgent or high priority, and the milestones before the release are closed.

## Build validation

- [x] `pnpm --filter web build` succeeds.
- [x] `pnpm --filter web start` serves the app.
- [x] The Stockfish files load from `public/stockfish`.

## Scope guardrails (won't have)

- [x] No multiplayer.
- [x] No cloud storage.
- [x] The session is saved only in localStorage.

## Release documents

- [x] `CHANGELOG.md`, `apps/web/RELEASE_NOTES.md`, `TECHNICAL_DECISIONS.md` and `CONSTRAINTS.md` are up to date.
- [x] The version is the same in both `package.json` files, the changelog and the release notes.

## After the deployment

PGN import, game analysis, practice, a variation and a refresh on
https://checkmate-vision.vercel.app:

- [ ] Chrome
- [ ] Safari
- [ ] Firefox
- [ ] A physical phone

Then:

- [ ] Tag `v1.0.0` and a GitHub release with the release notes.
