import { useEffect } from "react"
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MoveList } from "@/components/analysis/move-list"
import { OpeningName } from "@/components/analysis/opening-name"
import { GameProvider, useGameContext } from "@/context/game-context"
import { I18nProvider } from "@/context/i18n-context"
import pl from "@/i18n/dictionaries/pl.json"
import { parsePgn } from "@/lib/chess/fen-pgn"
import { positionFromParsedGame } from "@/lib/chess/game-line"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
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

function Capture() {
  const context = useGameContext()
  useEffect(() => {
    game = context
  })
  return null
}

function load(pgn: string) {
  const parsed = parsePgn(pgn)
  if (!parsed.ok) throw new Error(parsed.error)
  act(() => void game.restoreState(positionFromParsedGame(parsed.data)))
}

const name = () => screen.getByRole("group", { name: "Otwarcie" })
const moveTexts = () =>
  [...screen.getByTestId("move-list").querySelectorAll("li")].map(
    (row) => row.textContent
  )

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  render(
    <I18nProvider locale="pl" dictionary={pl}>
      <GameProvider>
        <Capture />
        <OpeningName />
        <MoveList />
      </GameProvider>
    </I18nProvider>
  )
})

afterEach(cleanup)

describe("the opening of a game", () => {
  it("shows nothing on an empty board", () => {
    expect(screen.queryByRole("group", { name: "Otwarcie" })).toBeNull()
  })

  it("follows the position on the board", async () => {
    load("1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6")
    act(() => game.goToMove(10))
    await waitFor(() => expect(name().textContent).toContain("sycylijska"))
    expect(name().textContent).toBe("Obrona sycylijskaB90Najdorf Variation")
    expect(screen.getByText("Najdorf Variation").lang).toBe("en")

    act(() => game.goToMove(1))
    expect(name().textContent).toBe("Debiut piona królewskiegoB00")
    act(() => game.goToMove(0))
    expect(name().textContent).toBe("Jeszcze bez nazwy")
  })

  it("marks the end between the two moves of a pair", async () => {
    load("1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6")
    await screen.findByTestId("end-of-known")

    expect(moveTexts().slice(2)).toEqual([
      "3.Nc3g6",
      "4.Be3",
      "koniec znanych linii",
      "4.…Bg7",
      "5.Qd2c6",
    ])
  })

  it("has no mark while every move is known", async () => {
    load("1. e4 e5 2. Nf3 Nc6 3. Bb5")
    await waitFor(() => expect(name().textContent).toContain("hiszpańska"))

    expect(screen.queryByText("koniec znanych linii")).toBeNull()
  })

  it("marks the end inside a variation and names its opening", async () => {
    load("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6")
    await waitFor(() => expect(name().textContent).toContain("hiszpańska"))
    act(() => game.goToMove(4))
    act(() => void game.makeMove("f1", "c4"))
    expect(name().textContent).toContain("Partia włoska")
    act(() => void game.makeMove("a7", "a5"))
    act(() => void game.makeMove("a2", "a3"))

    const variation = screen.getByTestId("variation")
    expect(within(variation).getByText("koniec znanych linii")).toBeTruthy()
    expect(screen.queryByTestId("end-of-known")).toBeNull()
    expect(name().textContent).toContain("Partia włoska")
  })

  it("shows nothing for a set-up position far from any opening", async () => {
    load(`[SetUp "1"]
[FEN "8/5k2/8/8/3K4/8/4P3/8 w - - 0 1"]

1. e4 Ke6`)

    await waitFor(() =>
      expect(screen.queryByRole("group", { name: "Otwarcie" })).toBeNull()
    )
    expect(screen.queryByText("koniec znanych linii")).toBeNull()
  })
})
