import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MoveCard } from "@/components/analysis/move-card"
import { I18nProvider } from "@/context/i18n-context"
import type { Locale } from "@/i18n/config"
import en from "@/i18n/dictionaries/en.json"
import pl from "@/i18n/dictionaries/pl.json"
import type { MoveClassification } from "@/lib/chess/classification"
import type { MoveReview } from "@/lib/chess/move-review"

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
const BEST: MoveReview["best"] = {
  uci: "b2b3",
  san: "Rb3+",
  score: { type: "cp", value: 300 },
}

const { ref, startVariation } = vi.hoisted(() => ({
  ref: {
    review: null as unknown,
    variationIndex: null as number | null,
    line: [] as unknown[],
    ui: { guessMode: false, engineEnabled: true },
    guessRevealed: false,
  },
  startVariation: vi.fn(),
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("@/lib/chess/move-review", () => ({ getMoveReview: () => ref.review }))
vi.mock("@/context/game-context", () => ({ getCurrentLine: () => ref.line }))
vi.mock("@/hooks/use-game", () => ({
  useGame: () => ({
    state: { variationIndex: ref.variationIndex, initialFen: START },
    startVariation,
  }),
}))
vi.mock("@/hooks/use-engine", () => ({
  useEngine: () => ({ state: { guessRevealed: ref.guessRevealed } }),
}))
vi.mock("@/hooks/use-ui", () => ({ useUI: () => ({ state: ref.ui }) }))

function review(
  classification: MoveClassification,
  winChanceLoss: number,
  best: MoveReview["best"]
): MoveReview {
  return {
    ply: 80,
    san: "c3",
    playedBy: "black",
    classification,
    scoreBefore: { type: "cp", value: 300 },
    scoreAfter: { type: "cp", value: 400 },
    winChanceLoss,
    best,
  }
}

function renderCard(locale: Locale = "pl") {
  return render(
    <I18nProvider locale={locale} dictionary={locale === "pl" ? pl : en}>
      <MoveCard />
    </I18nProvider>
  )
}

beforeEach(() => {
  ref.review = review("inaccuracy", 7.4, BEST)
  ref.variationIndex = null
  ref.line = [{}]
  ref.ui = { guessMode: false, engineEnabled: true }
  ref.guessRevealed = false
  startVariation.mockClear()
})

afterEach(cleanup)

// class, win chance lost, whether the engine preferred another move
const SENTENCES: [MoveClassification, number, boolean, string, string][] = [
  [
    "blunder",
    34.6,
    true,
    "Gruby błąd: tracisz 35% szans na korzystny wynik. Lepsze było Rb3+.",
    "Blunder: you lose 35% of your chances of a good result. Rb3+ was better.",
  ],
  [
    "blunder",
    34.6,
    false,
    "Gruby błąd: tracisz 35% szans na korzystny wynik.",
    "Blunder: you lose 35% of your chances of a good result.",
  ],
  [
    "blunder",
    0.4,
    true,
    "Gruby błąd. Lepsze było Rb3+.",
    "Blunder. Rb3+ was better.",
  ],
  [
    "mistake",
    14,
    true,
    "Błąd: tracisz 14% szans. Lepsze było Rb3+.",
    "Mistake: you lose 14% of your chances. Rb3+ was better.",
  ],
  [
    "mistake",
    14,
    false,
    "Błąd: tracisz 14% szans.",
    "Mistake: you lose 14% of your chances.",
  ],
  ["mistake", 0, true, "Błąd. Lepsze było Rb3+.", "Mistake. Rb3+ was better."],
  [
    "inaccuracy",
    7.4,
    true,
    "Niedokładność: tracisz 7% szans. Lepsze było Rb3+.",
    "Inaccuracy: you lose 7% of your chances. Rb3+ was better.",
  ],
  [
    "inaccuracy",
    7.4,
    false,
    "Niedokładność: tracisz 7% szans.",
    "Inaccuracy: you lose 7% of your chances.",
  ],
  ["inaccuracy", 0, false, "Niedokładność.", "Inaccuracy."],
  [
    "good",
    3,
    true,
    "Dobry ruch. Silnik wolał Rb3+.",
    "Good move. The engine preferred Rb3+.",
  ],
  ["good", 3, false, "Dobry ruch.", "Good move."],
  [
    "best",
    0,
    false,
    "Najlepszy ruch według silnika.",
    "The engine's best move.",
  ],
  [
    "best",
    1.2,
    true,
    "Ruch równie dobry jak Rb3+, wybór silnika.",
    "As good as Rb3+, the engine's choice.",
  ],
  ["great", 0, false, "Świetny ruch!", "Great move!"],
  ["brilliant", 0, false, "Genialny ruch!!", "Brilliant move!!"],
  ["brilliant", 1, true, "Genialny ruch!!", "Brilliant move!!"],
]

describe("MoveCard", () => {
  it.each(SENTENCES)(
    "describes %s (loss %s, other choice: %s) in both languages",
    (classification, loss, hasBest, polish, english) => {
      ref.review = review(classification, loss, hasBest ? BEST : null)
      renderCard("pl")
      expect(screen.getByTestId("move-sentence").textContent).toBe(polish)
      cleanup()
      renderCard("en")
      expect(screen.getByTestId("move-sentence").textContent).toBe(english)
    }
  )

  it("has a visible title, the move, its class and the evaluations", () => {
    renderCard()
    const card = screen.getByRole("region", { name: "Ten ruch" })
    expect(screen.getByRole("heading", { name: "Ten ruch" })).toBeTruthy()
    expect(card.textContent).toContain("40... c3?!")
    expect(card.textContent).toContain("Ocena: +3.0 → +4.0")
    expect(card.textContent).not.toContain("pkt proc.")
  })

  it("shows the better move as a variation", () => {
    renderCard()
    fireEvent.click(
      screen.getByRole("button", { name: "Pokaż Rb3+ w wariancie" })
    )
    expect(startVariation).toHaveBeenCalledWith(79, "b2b3")
  })

  it("has no button without a better move or inside a variation", () => {
    ref.review = review("best", 0, null)
    renderCard()
    expect(screen.queryByRole("button")).toBeNull()
    cleanup()

    ref.review = review("mistake", 12, BEST)
    ref.variationIndex = 1
    renderCard()
    expect(screen.getByTestId("move-card")).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("stays hidden in practice until the answer is revealed", () => {
    ref.ui = { guessMode: true, engineEnabled: true }
    renderCard()
    expect(screen.queryByTestId("move-card")).toBeNull()
    cleanup()

    ref.guessRevealed = true
    renderCard()
    expect(screen.getByTestId("move-card")).toBeTruthy()
  })

  it("is empty on the start position and before the analysis", () => {
    ref.review = null
    expect(renderCard().container.textContent).toBe("")
    cleanup()
    ref.line = []
    expect(renderCard().container.textContent).toBe("")
  })

  it("asks for the engine for a move of your own in a variation", () => {
    ref.review = null
    ref.variationIndex = 1
    ref.ui = { guessMode: false, engineEnabled: false }
    renderCard()
    expect(
      screen.getByText("Włącz silnik, aby ocenić swój ruch w wariancie.")
    ).toBeTruthy()
  })
})
