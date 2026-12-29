import { useEffect } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { OpeningFrame } from "@/components/board/opening-frame"
import { GameProvider, useGameContext } from "@/context/game-context"
import { I18nProvider } from "@/context/i18n-context"
import pl from "@/i18n/dictionaries/pl.json"
import { parsePgn } from "@/lib/chess/fen-pgn"
import { positionFromParsedGame } from "@/lib/chess/game-line"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("@/hooks/use-game", async () => ({
  useGame: (await import("@/context/game-context")).useGameContext,
}))
const engine = { guessRevealed: false }
vi.mock("@/hooks/use-engine", () => ({ useEngine: () => ({ state: engine }) }))
const ui = { guessMode: false }
vi.mock("@/hooks/use-ui", () => ({ useUI: () => ({ state: ui }) }))

let game: ReturnType<typeof useGameContext>

function Capture() {
  const context = useGameContext()
  useEffect(() => {
    game = context
  })
  return null
}

const view = () => (
  <I18nProvider locale="pl" dictionary={pl}>
    <GameProvider>
      <Capture />
      <OpeningFrame />
    </GameProvider>
  </I18nProvider>
)

function load(pgn: string) {
  const parsed = parsePgn(pgn)
  if (!parsed.ok) throw new Error(parsed.error)
  act(() => void game.restoreState(positionFromParsedGame(parsed.data)))
}

const moves = () =>
  screen
    .queryAllByTestId("opening-tile")
    .map((tile) => tile.getAttribute("data-move"))

beforeEach(() => {
  ui.guessMode = false
  engine.guessRevealed = false
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private report: (entries: object[]) => void) {}
      observe() {
        this.report([{ contentRect: { width: 760, height: 732 } }])
      }
      disconnect() {}
    }
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("OpeningFrame", () => {
  it("shows the known moves of the position, the rest as a number", async () => {
    render(view())
    await screen.findAllByTestId("opening-tile")

    expect(moves()).toHaveLength(12)
    expect(moves().at(-1)).toBe("rest")
    expect(screen.getByRole("img").getAttribute("aria-label")).toMatch(
      /^e4, .*\. Pozostałe ruchy: 9$/
    )

    load("1. e4 e5 2. Nf3 Nc6")
    expect(moves()).toContain("f1b5")
    expect(moves()).not.toContain("e2e4")
  })

  it("goes back from a game to its last known position", async () => {
    render(view())
    load("1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6")

    fireEvent.click(
      await screen.findByRole("button", { name: "Wróć do znanych linii" })
    )
    expect(game.state.currentMoveIndex).toBe(7)
    expect(screen.queryByText("Poza znanymi liniami")).toBeNull()
    expect(document.activeElement).toBe(screen.getByTestId("opening-frame"))
  })

  it("goes back inside a variation, or to the game before it", async () => {
    render(view())
    load("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6")
    act(() => game.goToMove(4))
    act(() => void game.makeMove("f1", "c4"))
    act(() => void game.makeMove("a7", "a5"))
    act(() => void game.makeMove("a2", "a3"))
    const back = { name: "Wróć do znanych linii" }
    fireEvent.click(await screen.findByRole("button", back))
    expect(game.state.variationIndex).toBe(1)

    act(() => game.goToMove(4))
    act(() => void game.makeMove("a2", "a3"))
    act(() => void game.makeMove("h7", "h5"))
    fireEvent.click(await screen.findByRole("button", back))
    expect(game.state.variationIndex).toBeNull()
    expect(game.state.currentMoveIndex).toBe(4)
  })

  it("has no way back in a position far from any opening", async () => {
    render(view())
    load(`[SetUp "1"]
[FEN "8/5k2/8/8/3K4/8/4P3/8 w - - 0 1"]

1. e4 Ke6`)

    expect(await screen.findByText("Poza znanymi liniami")).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("covers the moves in Practice until they are revealed", async () => {
    ui.guessMode = true
    const { rerender } = render(view())
    await act(async () => {})
    expect(moves()).toEqual([])
    expect(screen.getByText("Kontynuacje zakryte do odkrycia")).toBeTruthy()

    engine.guessRevealed = true
    rerender(view())
    expect(moves()).toHaveLength(12)
  })
})
