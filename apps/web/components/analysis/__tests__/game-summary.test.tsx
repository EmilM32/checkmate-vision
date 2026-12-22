import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { GameSummary } from "@/components/analysis/game-summary"
import { I18nProvider } from "@/context/i18n-context"
import type { Locale } from "@/i18n/config"
import en from "@/i18n/dictionaries/en.json"
import pl from "@/i18n/dictionaries/pl.json"

const NONE = {
  brilliant: 0,
  great: 0,
  best: 0,
  good: 0,
  inaccuracy: 0,
  mistake: 0,
  blunder: 0,
}

const { ref, goToMove, findKeyMove } = vi.hoisted(() => ({
  ref: { white: {}, black: {}, guessMode: false, guessRevealed: false },
  goToMove: vi.fn(),
  findKeyMove: vi.fn(() => 12),
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("@/lib/chess/key-moments", () => ({ findKeyMove }))
vi.mock("@/lib/chess/game-summary", () => ({
  getGameSummary: () => ({
    white: { accuracy: 91.25, counts: ref.white },
    black: { accuracy: 80, counts: ref.black },
  }),
}))
vi.mock("@/hooks/use-game", () => ({
  useGame: () => ({
    state: {
      history: [],
      initialFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      meta: { white: null, black: null },
      variationIndex: null,
      currentMoveIndex: 4,
    },
    goToMove,
  }),
}))
vi.mock("@/hooks/use-engine", () => ({
  useEngine: () => ({ state: { guessRevealed: ref.guessRevealed } }),
}))
vi.mock("@/hooks/use-ui", () => ({
  useUI: () => ({ state: { guessMode: ref.guessMode } }),
}))

function labels(locale: Locale) {
  render(
    <I18nProvider locale={locale} dictionary={locale === "pl" ? pl : en}>
      <GameSummary />
    </I18nProvider>
  )
  return screen
    .queryAllByRole("button")
    .map((button) =>
      [...button.children].map((part) => part.textContent!.trim()).join(" ")
    )
}

beforeEach(() => {
  ref.white = NONE
  ref.black = NONE
  ref.guessMode = false
  ref.guessRevealed = false
})

afterEach(cleanup)

describe("GameSummary", () => {
  it("names each count in the right form", () => {
    ref.white = { ...NONE, brilliant: 1, great: 1, inaccuracy: 1, mistake: 1 }
    ref.black = { ...NONE, brilliant: 2, great: 6, inaccuracy: 3, mistake: 3 }
    expect(labels("pl")).toEqual([
      "!! 1 Genialny",
      "! 1 Świetny",
      "?! 1 Niedokładność",
      "? 1 Błąd",
      "!! 2 Genialne",
      "! 6 Świetnych",
      "?! 3 Niedokładności",
      "? 3 Błędy",
    ])
    cleanup()
    expect(labels("en")).toEqual([
      "!! 1 Brilliant",
      "! 1 Great",
      "?! 1 Inaccuracy",
      "? 1 Mistake",
      "!! 2 Brilliant",
      "! 6 Great",
      "?! 3 Inaccuracies",
      "? 3 Mistakes",
    ])
  })

  it.each([
    [1, "?? 1 Gruby błąd", "?? 1 Blunder"],
    [4, "?? 4 Grube błędy", "?? 4 Blunders"],
    [5, "?? 5 Grubych błędów", "?? 5 Blunders"],
    [12, "?? 12 Grubych błędów", "?? 12 Blunders"],
    [22, "?? 22 Grube błędy", "?? 22 Blunders"],
  ])("inflects %i blunders", (count, polish, english) => {
    ref.white = { ...NONE, blunder: count }
    expect(labels("pl")).toEqual([polish])
    cleanup()
    expect(labels("en")).toEqual([english])
  })

  it("is named by its visible text and jumps to the next such move", () => {
    ref.black = { ...NONE, blunder: 2 }
    labels("pl")
    fireEvent.click(screen.getByRole("button", { name: "2 Grube błędy" }))
    expect(findKeyMove).toHaveBeenCalledWith([], expect.anything(), 4, 1, {
      classes: ["blunder"],
      side: "black",
    })
    expect(goToMove).toHaveBeenCalledWith(12)
  })

  it("is hidden in practice until the answer is revealed", () => {
    ref.guessMode = true
    labels("pl")
    expect(screen.queryByTestId("game-summary")).toBeNull()
    cleanup()
    ref.guessRevealed = true
    labels("pl")
    expect(screen.getByTestId("game-summary")).toBeTruthy()
  })
})
