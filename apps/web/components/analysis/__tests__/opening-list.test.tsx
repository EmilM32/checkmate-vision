import { useEffect } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { OpeningList } from "@/components/analysis/opening-list"
import {
  GameProvider,
  getCurrentLine,
  useGameContext,
} from "@/context/game-context"
import { I18nProvider } from "@/context/i18n-context"
import pl from "@/i18n/dictionaries/pl.json"
import { parsePgn } from "@/lib/chess/fen-pgn"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("@/hooks/use-game", async () => ({
  useGame: (await import("@/context/game-context")).useGameContext,
}))
const engine = {
  guessRevealed: false,
  pvLines: [] as { id: number; pv: string[] }[],
}
vi.mock("@/hooks/use-engine", () => ({ useEngine: () => ({ state: engine }) }))
const ui = { guessMode: false, engineEnabled: false }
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
      <OpeningList />
    </GameProvider>
  </I18nProvider>
)

function load(pgn: string) {
  const parsed = parsePgn(pgn)
  if (!parsed.ok) throw new Error(parsed.error)
  act(() => void game.loadPgnGame(parsed.data))
}

const line = () => getCurrentLine(game.state).map(({ san }) => san)
const row = (name: RegExp) => screen.getByRole("button", { name })

beforeEach(() => {
  ui.guessMode = false
  engine.guessRevealed = false
  engine.pvLines = []
  ui.engineEnabled = false
})
afterEach(cleanup)

describe("OpeningList", () => {
  it("lists every known move with its opening and its share", async () => {
    render(view())
    expect(await screen.findAllByRole("listitem")).toHaveLength(20)

    const bar = (name: RegExp) =>
      row(name).querySelector<HTMLElement>("[data-testid=opening-share]")!.style
        .width
    expect(row(/^1\. e4/).textContent).toMatch(
      /^1\. e4Debiut piona królewskiego(\d+%)\1 partii, Wygrane białych \d+%, remisy \d+%, wygrane czarnych \d+%B00$/
    )
    expect(bar(/^1\. e4/)).toBe("100%")
    expect(parseFloat(bar(/^1\. d4/))).toBeLessThan(100)
    expect(parseFloat(bar(/^1\. d4/))).toBeGreaterThan(
      parseFloat(bar(/^1\. c4/))
    )
  })

  it("plays a tapped move, but not the reply on a double tap", async () => {
    render(view())
    await screen.findAllByRole("listitem")

    fireEvent.click(row(/^1\. e4/), { detail: 1 })
    expect(line()).toEqual(["e4"])
    expect(document.activeElement).toBe(screen.getByTestId("opening-list"))
    fireEvent.click(row(/^1\.\.\. c5/), { detail: 2 })
    expect(line()).toEqual(["e4"])

    // Without a pointer the focus goes on to the first new move.
    fireEvent.click(row(/^1\.\.\. c5/))
    expect(line()).toEqual(["e4", "c5"])
    expect(document.activeElement).toBe(screen.getAllByRole("button")[0])
  })

  it("keeps the game, and brings back a replaced variation", async () => {
    render(view())
    await screen.findAllByRole("listitem")
    load("1. e4 e5 2. Nf3 Nc6")
    act(() => game.goToMove(1))
    act(() => void game.makeMove("c7", "c5"))
    act(() => game.goToMove(0))

    fireEvent.click(row(/^1\. d4/), { detail: 1 })
    expect(game.state.history).toHaveLength(4)
    expect(screen.getByRole("status").textContent).toBe("Zastąpiono wariant")
    fireEvent.click(row(/^Cofnij$/), { detail: 1 })
    expect(game.state.variation?.moves[0]?.san).toBe("c5")
    expect(document.activeElement).toBe(screen.getByTestId("opening-list"))
  })

  it("says when the known lines are over, and leads back", async () => {
    render(view())
    load("1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6")

    expect(await screen.findByText("Poza znanymi liniami")).toBeTruthy()
    fireEvent.click(row(/^Wróć do znanych linii$/), { detail: 1 })
    expect(game.state.currentMoveIndex).toBe(7)
    expect(row(/^4\.\.\. c6/)).toBeTruthy()
  })

  it("is covered in Practice until the moves are revealed", async () => {
    ui.guessMode = true
    const { rerender } = render(view())
    await act(async () => {})
    expect(screen.queryAllByRole("listitem")).toEqual([])
    expect(screen.getByText("Kontynuacje zakryte do odkrycia")).toBeTruthy()

    engine.guessRevealed = true
    rerender(view())
    expect(screen.getAllByRole("listitem")).toHaveLength(20)
  })

  it("has the marks of the engine and of the game", async () => {
    ui.engineEnabled = true
    engine.pvLines = [{ id: 1, pv: ["e2e4"] }]
    render(view())
    await screen.findAllByRole("listitem")
    load("1. d4 d5")
    act(() => game.goToMove(0))

    expect(row(/^1\. e4 .*Ruch nr 1 silnika/)).toBeTruthy()
    expect(row(/^1\. d4 .*Następny ruch w partii/)).toBeTruthy()
    expect(screen.getAllByTestId("opening-engine-rank")).toHaveLength(1)
  })
})
