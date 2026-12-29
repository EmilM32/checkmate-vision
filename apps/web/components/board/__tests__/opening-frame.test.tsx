import { useEffect, useRef } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { OpeningFrame } from "@/components/board/opening-frame"
import { VariationUndo } from "@/components/board/variation-undo"
import {
  GameProvider,
  getCurrentLine,
  useGameContext,
} from "@/context/game-context"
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

function Frame() {
  const areaRef = useRef<HTMLDivElement>(null)
  return (
    <>
      <VariationUndo returnFocusRef={areaRef} />
      <OpeningFrame areaRef={areaRef} />
    </>
  )
}

const view = () => (
  <I18nProvider locale="pl" dictionary={pl}>
    <GameProvider>
      <Capture />
      <Frame />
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

const tile = (move: string) =>
  screen
    .getAllByTestId("opening-tile")
    .find((node) => node.getAttribute("data-move") === move)!
const preview = () => screen.queryByTestId("opening-preview")?.textContent
const press = (key: string) =>
  fireEvent.keyDown(document.activeElement!, { key })
const line = () => getCurrentLine(game.state).map(({ san }) => san)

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
    expect(tile("rest").getAttribute("aria-label")).toBe("Pozostałe ruchy: 9")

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

  it("names the move under the pointer, and changes nothing", async () => {
    render(view())
    await screen.findAllByTestId("opening-tile")
    const before = game.state

    fireEvent.mouseOver(tile("e2e4").querySelector("path")!)
    expect(preview()).toBe("1. e4B00Debiut piona królewskiego")
    fireEvent.mouseOver(tile("rest"))
    expect(preview()).toBe("Pozostałe ruchy: 9")
    fireEvent.keyDown(document.body, { key: "Escape" })
    expect(preview()).toBeUndefined()
    expect(game.state).toBe(before)
  })

  it("keeps the last name for a move to a position without one", async () => {
    render(view())
    await screen.findAllByTestId("opening-tile")
    load("1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6")

    // 5. Nc3 has no name of its own.
    fireEvent.mouseOver(tile("b1c3"))
    expect(preview()).toMatch(/^5\. Nc3B\d\dObrona sycylijska/)
  })

  it("plays a clicked move, but not the reply on a double click", async () => {
    render(view())
    await screen.findAllByTestId("opening-tile")

    fireEvent.click(tile("e2e4"), { detail: 1 })
    expect(line()).toEqual(["e4"])
    fireEvent.click(tile("c7c5"), { detail: 2 })
    expect(line()).toEqual(["e4"])
  })

  it("replaces a variation, not the game, and can bring it back", async () => {
    render(view())
    await screen.findAllByTestId("opening-tile")
    load("1. e4 e5 2. Nf3 Nc6")
    act(() => game.goToMove(1))
    act(() => void game.makeMove("c7", "c5"))
    expect(screen.queryByRole("button", { name: "Cofnij" })).toBeNull()

    act(() => game.goToMove(0))
    fireEvent.click(tile("d2d4"), { detail: 1 })
    expect(line()).toEqual(["d4"])
    expect(game.state.history).toHaveLength(4)
    expect(screen.getByRole("status").textContent).toBe("Zastąpiono wariant")

    fireEvent.click(screen.getByRole("button", { name: "Cofnij" }))
    expect(game.state.variation?.moves[0]?.san).toBe("c5")
    expect(line()).toEqual([])
    expect(screen.queryByRole("button", { name: "Cofnij" })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole("toolbar"))
  })

  it("is one stop for Tab, with arrows, Home and End inside", async () => {
    render(view())
    await screen.findAllByTestId("opening-tile")
    const stops = () =>
      screen
        .getAllByTestId("opening-tile")
        .filter((node) => node.getAttribute("tabindex") === "0")
    expect(stops()).toEqual([tile("e2e4")])

    act(() => tile("e2e4").focus())
    expect(preview()).toMatch(/^1\. e4/)
    expect(press("ArrowRight")).toBe(false)
    expect(document.activeElement).toBe(tile(moves()[1]!))
    expect(stops()).toEqual([document.activeElement])
    press("Home")
    press("ArrowUp")
    expect(document.activeElement).toBe(tile("rest"))
    press("ArrowDown")
    expect(document.activeElement).toBe(tile("e2e4"))
    press("End")
    expect(document.activeElement).toBe(tile("rest"))
  })

  it("opens the rest of the moves and plays on from the keyboard", async () => {
    render(view())
    await screen.findAllByTestId("opening-tile")
    const first = moves()

    act(() => tile("rest").focus())
    press("Enter")
    expect(moves()).toHaveLength(10)
    expect(moves().filter((move) => first.includes(move))).toEqual(["rest"])
    expect(tile("rest").getAttribute("aria-label")).toBe("Pozostałe ruchy: 11")
    const move = moves()[0]!
    expect(document.activeElement).toBe(tile(move))

    press(" ")
    expect(game.state.history).toHaveLength(1)
    expect(document.activeElement?.getAttribute("data-move")).toBe(moves()[0])
  })

  it("keeps the focus where the known lines end", async () => {
    render(view())
    await screen.findAllByTestId("opening-tile")
    act(() => tile("e2e4").focus())
    for (let ply = 0; ply < 60 && moves().length > 0; ply++) press("Enter")

    expect(screen.getByText("Koniec znanych linii")).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByTestId("opening-frame"))
  })
})
