import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { AppProviders, useGameContext, useUIContext } from "@/context"
import { initialEngineState } from "@/context/engine-context"
import { initialGameState, type GameState } from "@/context/game-context"
import { initialUIState, type UIState } from "@/context/ui-context"
import { parsePgn } from "@/lib/chess/fen-pgn"
import {
  playMove,
  positionFromFen,
  positionFromParsedGame,
} from "@/lib/chess/game-line"
import { SAMPLE_GAME_PGN } from "@/lib/chess/sample-game"
import {
  readPersistedSession,
  selectPersistableEngineState,
  writePersistedSession,
} from "@/lib/persistence/session-storage"

// The engine needs a real Web Worker.
vi.mock("@/components/analysis/engine-connector", () => ({
  EngineConnector: () => null,
}))

// Node's own localStorage shadows the one from happy-dom.
class LocalStorageMock {
  private store = new Map<string, string>()

  getItem(key: string) {
    return this.store.get(key) ?? null
  }

  setItem(key: string, value: string) {
    this.store.set(key, value)
  }

  removeItem(key: string) {
    this.store.delete(key)
  }
}

const AFTER_AUTOSAVE_MS = 1000

function save(game: GameState, ui: UIState = initialUIState) {
  writePersistedSession({
    game,
    ui,
    engine: selectPersistableEngineState(initialEngineState),
  })
}

function openApp(search: string) {
  window.history.replaceState(null, "", `/${search}`)
  const { result } = renderHook(
    () => ({ game: useGameContext().state, ui: useUIContext().state }),
    { wrapper: AppProviders }
  )
  return result
}

function sampleGame() {
  const parsed = parsePgn(SAMPLE_GAME_PGN)
  if (!parsed.ok) throw new Error("The sample PGN must parse")
  return positionFromParsedGame(parsed.data)
}

describe("sample game link", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal("localStorage", new LocalStorageMock())
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    window.history.replaceState(null, "", "/")
  })

  it("opens the sample game on a first visit", () => {
    expect(openApp("?sample=1").current.game).toEqual(sampleGame())
  })

  it("opens an empty board without the parameter", () => {
    expect(openApp("").current.game).toEqual(initialGameState)
  })

  it("keeps a saved game, on the board and in storage", () => {
    const saved = playMove(initialGameState, "e2", "e4")!
    save(saved)

    const app = openApp("?sample=1")
    act(() => vi.advanceTimersByTime(AFTER_AUTOSAVE_MS))

    expect(app.current.game.history.map((move) => move.san)).toEqual(["e4"])
    expect(
      readPersistedSession()?.game.history.map((move) => move.san)
    ).toEqual(["e4"])
  })

  it("keeps a saved custom position that has no moves", () => {
    const fen = "8/8/8/4k3/8/8/4P3/4K3 w - - 0 1"
    save(positionFromFen(fen)!)

    expect(openApp("?sample=1").current.game.fen).toBe(fen)
  })

  // Every visit autosaves, so an earlier look at the empty board leaves a
  // session without a game in it.
  it("opens the sample over a saved empty board and keeps the settings", () => {
    save(initialGameState, { ...initialUIState, boardFlipped: true })

    const app = openApp("?sample=1")

    expect(app.current.game).toEqual(sampleGame())
    expect(app.current.ui.boardFlipped).toBe(true)
  })
})
