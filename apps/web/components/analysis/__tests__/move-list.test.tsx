import { useEffect } from "react"
import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MoveList } from "@/components/analysis/move-list"
import {
  GameProvider,
  useGameContext,
  type GameState,
} from "@/context/game-context"
import { I18nProvider } from "@/context/i18n-context"
import en from "@/i18n/dictionaries/en.json"
import { parsePgn } from "@/lib/chess/fen-pgn"
import { positionFromParsedGame } from "@/lib/chess/game-line"
import { SAMPLE_GAME_PGN } from "@/lib/chess/sample-game"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
// The real hook reads the providers from "@/context", which also starts
// the engine and the saved session.
vi.mock("@/hooks/use-game", async () => ({
  useGame: (await import("@/context/game-context")).useGameContext,
}))
vi.mock("@/hooks/use-engine", () => ({
  useEngine: () => ({ state: { guessRevealed: false } }),
}))
vi.mock("@/hooks/use-ui", () => ({
  useUI: () => ({ state: { guessMode: false } }),
}))

let game: ReturnType<typeof useGameContext>
const drawn = new Set<number>()

function Capture() {
  const context = useGameContext()
  useEffect(() => {
    game = context
  })
  return null
}

/** The sample game; drawing a move reads its `san`, which notes its ply. */
function watchedGame(): GameState {
  const parsed = parsePgn(SAMPLE_GAME_PGN)
  if (!parsed.ok) throw new Error(parsed.error)
  const state = positionFromParsedGame(parsed.data)
  return {
    ...state,
    history: state.history.map((move, index) => {
      const { san } = move
      return Object.defineProperty({ ...move }, "san", {
        enumerable: true,
        get() {
          drawn.add(index + 1)
          return san
        },
      })
    }),
  }
}

function drawnBy(change: () => void) {
  drawn.clear()
  act(change)
  return [...drawn].sort((a, b) => a - b)
}

const activeMove = () =>
  screen
    .getAllByRole("button")
    .find((button) => button.getAttribute("aria-current") === "step")
    ?.textContent

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  render(
    <I18nProvider locale="en" dictionary={en}>
      <GameProvider>
        <Capture />
        <MoveList />
      </GameProvider>
    </I18nProvider>
  )
  act(() => void game.restoreState(watchedGame()))
})

afterEach(cleanup)

describe("MoveList in a long game", () => {
  it("draws only the previous and the current move on a step", () => {
    const { length } = game.state.history
    expect(length).toBeGreaterThanOrEqual(80)
    expect(drawn.size).toBe(length)

    act(() => game.goToMove(40))
    expect(drawnBy(() => game.stepForward())).toEqual([40, 41])
    expect(activeMove()).toBe(game.state.history[40]!.san)
    expect(drawnBy(() => game.stepBack())).toEqual([40, 41])
    expect(drawnBy(() => game.goToMove(10))).toEqual([10, 40])
  })

  it("draws only the move that was just analysed", () => {
    act(() => game.goToMove(40))
    const analyse = (ply: number) =>
      game.annotateMove(ply, {
        scoreBefore: { type: "cp", value: 20 },
        scoreAfter: { type: "cp", value: -300 },
        delta: -320,
        classification: "blunder",
      })

    // The copy with the score is a plain object, so ply 11 is not noted.
    const others = drawnBy(() => analyse(11)).filter((ply) => ply !== 11)
    expect(others).toEqual([])
    expect(screen.getAllByRole("button", { name: /, Blunder$/ })).toHaveLength(
      1
    )
    expect(drawnBy(() => analyse(12)).filter((ply) => ply !== 12)).toEqual([])
    expect(screen.getAllByRole("button", { name: /, Blunder$/ })).toHaveLength(
      2
    )
  })
})
