import { cleanup, render, screen } from "@testing-library/react"
import { Chess, DEFAULT_POSITION } from "chess.js"
import { afterEach, describe, expect, it, vi } from "vitest"

import { PlayerBar } from "@/components/board/player-bar"
import { initialGameState, type GameState } from "@/context/game-context"
import { I18nProvider } from "@/context/i18n-context"
import type { Locale } from "@/i18n/config"
import en from "@/i18n/dictionaries/en.json"
import pl from "@/i18n/dictionaries/pl.json"

const { ref } = vi.hoisted(() => ({ ref: { state: {} as unknown } }))

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("@/hooks/use-game", () => ({ useGame: () => ({ state: ref.state }) }))

function entries(moves: string, from = DEFAULT_POSITION) {
  const chess = new Chess(from)
  return moves.split(" ").map((san) => {
    chess.move(san)
    return {
      san,
      fen: chess.fen(),
      scoreBefore: null,
      scoreAfter: null,
      delta: null,
      classification: null,
    }
  })
}

function renderBars(state: Partial<GameState>, locale: Locale = "pl") {
  ref.state = { ...initialGameState, ...state }
  render(
    <I18nProvider locale={locale} dictionary={locale === "pl" ? pl : en}>
      <PlayerBar color="black" />
      <PlayerBar color="white" />
    </I18nProvider>
  )
}

const captured = (side: "white" | "black") =>
  screen.queryByTestId(`captured-by-${side}`)

// White takes two pawns, a knight and a queen; Black a bishop and two pawns.
const history = entries(
  "e4 d5 exd5 Qxd5 Nc3 Qxg2 Bxg2 Nc6 Bxc6+ bxc6 Nf3 e5 Nxe5"
)

afterEach(cleanup)

describe("PlayerBar captures", () => {
  it("shows nothing before the first capture", () => {
    renderBars({})

    expect(captured("white")).toBeNull()
    expect(captured("black")).toBeNull()
  })

  it("names and counts the pieces each side has captured", () => {
    renderBars({ history, currentMoveIndex: history.length })

    expect(captured("white")?.getAttribute("aria-label")).toBe(
      "Zbite przez białe: 4 (hetman, skoczek, 2 pionki)"
    )
    expect(captured("white")?.textContent).toBe("×2")
    expect(captured("white")?.querySelectorAll("svg")).toHaveLength(3)
    expect(captured("black")?.getAttribute("aria-label")).toBe(
      "Zbite przez czarne: 3 (goniec, 2 pionki)"
    )
  })

  it("follows the move shown on the board", () => {
    renderBars({ history, currentMoveIndex: 3 }, "en")

    expect(captured("white")?.getAttribute("aria-label")).toBe(
      "Captured by White: 1 (pawn)"
    )
    expect(captured("white")?.textContent).toBe("")
  })

  it("counts the captures of a shown variation", () => {
    const main = history.slice(0, 2)
    renderBars(
      {
        history,
        currentMoveIndex: 2,
        variation: {
          branchIndex: 2,
          moves: entries("Nc3 dxe4 Nxe4", main[1]!.fen),
        },
        variationIndex: 2,
      },
      "en"
    )

    expect(captured("white")).toBeNull()
    expect(captured("black")?.getAttribute("aria-label")).toBe(
      "Captured by Black: 1 (pawn)"
    )
  })
})
