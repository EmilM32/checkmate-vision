import { type ReactNode } from "react"
import { act, cleanup, fireEvent, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { GameProvider } from "@/context/game-context"
import { useBoardKeyboard } from "@/hooks/use-board-keyboard"
import { useGame } from "@/hooks/use-game"
import { parsePgn } from "@/lib/chess/fen-pgn"

// Knights going out and back: 20 plies, enough for a held arrow.
const PGN = Array.from({ length: 10 }, (_, round) =>
  round % 2 === 0 ? `${round + 1}. Nf3 Nf6` : `${round + 1}. Ng1 Ng8`
).join(" ")

const wrapper = ({ children }: { children: ReactNode }) => (
  <GameProvider>{children}</GameProvider>
)

function press(key: "ArrowLeft" | "ArrowRight", times = 1) {
  for (let count = 0; count < times; count++) {
    fireEvent.keyDown(document, { key })
  }
}

function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

function openGame(at: number) {
  const parsed = parsePgn(PGN)
  if (!parsed.ok) throw new Error(parsed.error)
  const { result } = renderHook(
    () => {
      useBoardKeyboard()
      return useGame()
    },
    { wrapper }
  )
  act(() => {
    result.current.loadPgnGame(parsed.data)
  })
  act(() => {
    result.current.goToMove(at)
  })
  wait(200)
  expect(result.current.state.currentMoveIndex).toBe(at)
  return result
}

// These run on the real game state: inside one `act` React has the update but
// has not rendered it, which is the moment a held key used to be lost.
describe("useBoardKeyboard on a real game", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it.each([
    ["ArrowRight", 0, 4],
    ["ArrowLeft", 20, 16],
  ] as const)(
    "keeps an %s that lands before the published step renders",
    (key, start, end) => {
      const game = openGame(start)

      press(key, 3)
      act(() => {
        vi.advanceTimersByTime(100)
        press(key)
      })
      wait(200)

      expect(game.current.state.currentMoveIndex).toBe(end)
    }
  )

  it("keeps the step when the render takes longer than the throttle", () => {
    const game = openGame(0)

    press("ArrowRight", 3)
    act(() => {
      vi.advanceTimersByTime(250)
      press("ArrowRight")
    })
    wait(200)

    expect(game.current.state.currentMoveIndex).toBe(4)
  })

  it("keeps the step inside a variation", () => {
    const game = openGame(2)
    for (const [from, to] of [
      ["e2", "e4"],
      ["e7", "e5"],
      ["d2", "d4"],
      ["d7", "d5"],
      ["a2", "a3"],
    ] as const) {
      act(() => {
        game.current.makeMove(from, to)
      })
    }
    act(() => {
      game.current.goToVariationMove(1)
    })
    wait(200)

    press("ArrowRight", 3)
    act(() => {
      vi.advanceTimersByTime(100)
      press("ArrowLeft")
    })
    wait(200)

    expect(game.current.state.variationIndex).toBe(3)
  })

  it("counts from the clicked move after two arrows cancel out", () => {
    const game = openGame(4)

    press("ArrowRight", 2)
    press("ArrowLeft")
    wait(200)
    expect(game.current.state.currentMoveIndex).toBe(5)

    act(() => {
      game.current.goToMove(12)
    })
    press("ArrowRight")
    wait(200)

    expect(game.current.state.currentMoveIndex).toBe(13)
  })
})
