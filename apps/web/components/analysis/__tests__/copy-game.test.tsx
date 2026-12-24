import { useEffect } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CopyGame } from "@/components/analysis/copy-game"
import { GameProvider, useGameContext } from "@/context/game-context"
import { I18nProvider } from "@/context/i18n-context"
import en from "@/i18n/dictionaries/en.json"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("@/hooks/use-game", async () => ({
  useGame: (await import("@/context/game-context")).useGameContext,
}))

const writeText = vi.fn<(text: string) => Promise<void>>()
let game: ReturnType<typeof useGameContext>

function Capture() {
  const context = useGameContext()
  useEffect(() => {
    game = context
  })
  return null
}

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name })

async function click(name: string) {
  await act(async () => {
    fireEvent.click(button(name))
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  writeText.mockReset().mockResolvedValue()
  vi.stubGlobal("navigator", { clipboard: { writeText } })
  render(
    <I18nProvider locale="en" dictionary={en}>
      <GameProvider>
        <Capture />
        <CopyGame />
      </GameProvider>
    </I18nProvider>
  )
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("CopyGame", () => {
  it("is hidden while there is nothing to copy", () => {
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("copies the shown position, and says so for a moment", async () => {
    act(() => void game.makeMove("e2", "e4"))
    act(() => void game.makeMove("e7", "e5"))
    act(() => game.goToMove(1))
    const { fen } = game.state

    await click("Copy FEN")

    expect(writeText).toHaveBeenCalledExactlyOnceWith(fen)
    expect(button("Copy FEN").textContent).toBe("Copied")
    expect(screen.getByRole("status").textContent).toBe("FEN copied")

    act(() => void vi.advanceTimersByTime(2000))
    expect(button("Copy FEN").textContent).toBe("Copy FEN")
    expect(screen.getByRole("status").textContent).toBe("")
  })

  it("copies the whole game, also from its middle", async () => {
    act(() => void game.makeMove("e2", "e4"))
    act(() => void game.makeMove("e7", "e5"))
    act(() => game.goToMove(1))

    await click("Copy PGN")

    expect(writeText.mock.calls[0]![0]).toContain("1. e4 e5 *")
  })

  it("offers only the FEN of a position without moves", () => {
    act(() => void game.setPositionFromFen("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"))
    expect(button("Copy FEN").disabled).toBe(false)
    expect(button("Copy PGN").disabled).toBe(true)
  })

  it("reports a refused clipboard", async () => {
    act(() => void game.makeMove("e2", "e4"))
    writeText.mockRejectedValueOnce(new Error("denied"))
    await click("Copy FEN")
    expect(screen.getByRole("alert").textContent).toMatch(/Could not copy/)

    await click("Copy FEN")
    expect(screen.queryByRole("alert")).toBeNull()
  })
})
