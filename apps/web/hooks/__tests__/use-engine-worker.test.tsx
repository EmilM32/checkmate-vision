import React from "react"
import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { EngineConnector } from "@/components/analysis/engine-connector"
import { EngineProvider, useEngineContext } from "@/context/engine-context"
import { GameProvider, useGameContext } from "@/context/game-context"
import { UIProvider, useUIContext } from "@/context/ui-context"
import { useEngineWorker } from "@/hooks/use-engine-worker"
import { analysisCache } from "@/lib/engine/analysis-cache"
import { STOP_TIMEOUT_MS } from "@/lib/engine/uci-engine"

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
const AFTER_E4_FEN =
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
const BLACK_CHECKMATED_FEN =
  "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4"

class FakeStockfish {
  static instances: FakeStockfish[] = []

  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: ((event: unknown) => void) | null = null
  commands: string[] = []

  constructor() {
    FakeStockfish.instances.push(this)
  }

  postMessage(command: string) {
    this.commands.push(command)
  }

  terminate() {}

  emit(line: string) {
    this.onmessage?.(new MessageEvent("message", { data: line }))
  }

  crash(message: string) {
    this.onerror?.(new ErrorEvent("error", { message }))
  }
}

function renderEngineHarness() {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <GameProvider>
      <EngineProvider>{children}</EngineProvider>
    </GameProvider>
  )

  const { result } = renderHook(
    () => ({
      worker: useEngineWorker(),
      game: useGameContext(),
      engine: useEngineContext(),
    }),
    { wrapper }
  )

  return {
    get current() {
      return result.current
    },
    get stockfish() {
      const instance = FakeStockfish.instances.at(-1)
      if (!instance) throw new Error("worker not started")
      return instance
    },
  }
}

function emit(harness: ReturnType<typeof renderEngineHarness>, line: string) {
  act(() => {
    harness.stockfish.emit(line)
  })
}

function flushTimers() {
  act(() => {
    vi.advanceTimersByTime(500)
  })
}

function startEngine(harness: ReturnType<typeof renderEngineHarness>) {
  act(() => {
    harness.current.worker.start()
  })
  emit(harness, "uciok")
  emit(harness, "readyok")
}

describe("useEngineWorker", () => {
  beforeEach(() => {
    analysisCache.clear()
    vi.useFakeTimers()
    FakeStockfish.instances = []
    vi.stubGlobal("Worker", FakeStockfish)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("configures the engine before it reports ready", () => {
    const harness = renderEngineHarness()
    act(() => {
      harness.current.worker.start()
    })
    emit(harness, "uciok")

    expect(harness.stockfish.commands).toEqual([
      "uci",
      "setoption name Hash value 32",
      "setoption name MultiPV value 3",
      "isready",
    ])
  })

  it("analyzes the current position once the engine is ready", () => {
    const harness = renderEngineHarness()
    startEngine(harness)

    expect(harness.stockfish.commands).toContain(`position fen ${START_FEN}`)
    expect(harness.current.engine.state.isAnalyzing).toBe(true)
  })

  it("stores scores from white's perspective when black is to move", () => {
    const harness = renderEngineHarness()
    startEngine(harness)

    act(() => {
      harness.current.game.setPositionFromFen(AFTER_E4_FEN)
    })
    flushTimers()
    emit(harness, "bestmove e2e4")

    expect(harness.stockfish.commands.at(-2)).toBe(
      `position fen ${AFTER_E4_FEN}`
    )

    emit(harness, "info depth 12 multipv 1 score cp -40 pv e7e5")
    emit(harness, "info depth 12 multipv 2 score mate 3 pv d7d5")

    const { state } = harness.current.engine
    expect(state.evaluation).toEqual({ type: "cp", value: 40 })
    expect(state.pvLines).toEqual([
      { id: 1, score: { type: "cp", value: 40 }, pv: ["e7e5"] },
      { id: 2, score: { type: "mate", value: -3 }, pv: ["d7d5"] },
    ])
  })

  it("does not hang on a checkmated position", () => {
    const harness = renderEngineHarness()
    startEngine(harness)

    act(() => {
      harness.current.game.setPositionFromFen(BLACK_CHECKMATED_FEN)
    })
    flushTimers()
    emit(harness, "bestmove e2e4")
    flushTimers()

    expect(harness.stockfish.commands).not.toContain(
      `position fen ${BLACK_CHECKMATED_FEN}`
    )
    expect(harness.current.engine.state.isAnalyzing).toBe(false)
    expect(harness.current.engine.state.evaluation).toEqual({
      type: "mate",
      value: 0,
    })

    const commandCount = harness.stockfish.commands.length
    act(() => {
      harness.current.game.setPositionFromFen(START_FEN)
    })
    flushTimers()

    // The engine is idle, so the next position starts without a stop/bestmove
    // round-trip.
    expect(harness.stockfish.commands.slice(commandCount)).toEqual([
      `position fen ${START_FEN}`,
      "go depth 22 movetime 12000",
    ])
  })

  it("recovers when stockfish reports bestmove (none)", () => {
    const harness = renderEngineHarness()
    startEngine(harness)

    emit(harness, "bestmove (none)")

    expect(harness.current.engine.state.isAnalyzing).toBe(false)
  })

  it("classifies a move only from the search of the resulting position", () => {
    const harness = renderEngineHarness()
    startEngine(harness)

    emit(harness, "info depth 12 multipv 1 score cp 30 pv e2e4")
    act(() => {
      harness.current.game.makeMove("e2", "e4")
    })
    flushTimers()

    // The interrupted search of the starting position finishes first.
    emit(harness, "bestmove e2e4")
    expect(harness.current.game.state.history[0]?.classification).toBeNull()

    emit(harness, "info depth 12 multipv 1 score cp -35 pv e7e5")
    emit(harness, "info depth 12 multipv 2 score cp -50 pv c7c5")
    emit(harness, "bestmove e7e5")

    expect(harness.current.game.state.history[0]).toMatchObject({
      scoreBefore: { type: "cp", value: 30 },
      scoreAfter: { type: "cp", value: 35 },
      classification: "best",
    })
  })

  describe("analysis cache", () => {
    function emitLines(
      harness: ReturnType<typeof renderEngineHarness>,
      depth: number,
      scores: string[]
    ) {
      scores.forEach((score, index) => {
        emit(
          harness,
          `info depth ${depth} multipv ${index + 1} score ${score} pv e2e4`
        )
      })
    }

    it("reuses a complete result when returning to a position", () => {
      const harness = renderEngineHarness()
      startEngine(harness)
      emitLines(harness, 22, ["cp 30", "cp 20", "cp 10"])
      emit(harness, "bestmove e2e4")

      act(() => {
        harness.current.game.setPositionFromFen(AFTER_E4_FEN)
      })
      flushTimers()
      emit(harness, "bestmove e7e5")
      act(() => {
        harness.current.game.setPositionFromFen(START_FEN)
      })
      flushTimers()

      const positions = harness.stockfish.commands.filter(
        (command) => command === `position fen ${START_FEN}`
      )
      expect(positions).toHaveLength(1)
      expect(harness.current.engine.state).toMatchObject({
        isAnalyzing: false,
        depth: 22,
        evaluation: { type: "cp", value: 30 },
      })
      expect(harness.current.engine.state.pvLines).toHaveLength(3)
    })

    it("shows a partial live result until the search goes deeper", () => {
      analysisCache.set(AFTER_E4_FEN, 3, {
        depth: 18,
        complete: false,
        lines: [
          { id: 1, score: { type: "cp", value: 35 }, pv: ["e7e5"] },
          { id: 2, score: { type: "cp", value: 20 }, pv: ["c7c5"] },
          { id: 3, score: { type: "cp", value: 10 }, pv: ["d7d5"] },
        ],
      })
      const harness = renderEngineHarness()
      startEngine(harness)
      act(() => {
        harness.current.game.setPositionFromFen(AFTER_E4_FEN)
      })
      flushTimers()
      emit(harness, "bestmove e2e4")

      // Shown at once, and the live search still runs.
      expect(harness.stockfish.commands.at(-2)).toBe(
        `position fen ${AFTER_E4_FEN}`
      )
      expect(harness.current.engine.state.evaluation).toEqual({
        type: "cp",
        value: 35,
      })

      emit(harness, "info depth 10 multipv 1 score cp -80 pv d7d5")
      expect(harness.current.engine.state.evaluation).toEqual({
        type: "cp",
        value: 35,
      })

      emit(harness, "info depth 19 multipv 1 score cp -40 pv e7e5")
      expect(harness.current.engine.state.evaluation).toEqual({
        type: "cp",
        value: 40,
      })
    })

    it("does not show a cached result that asked for fewer lines", () => {
      analysisCache.set(AFTER_E4_FEN, 2, {
        depth: 30,
        complete: false,
        lines: [
          { id: 1, score: { type: "cp", value: 35 }, pv: ["e7e5"] },
          { id: 2, score: { type: "cp", value: 10 }, pv: ["c7c5"] },
        ],
      })
      const harness = renderEngineHarness()
      startEngine(harness)
      act(() => {
        harness.current.game.setPositionFromFen(AFTER_E4_FEN)
      })
      flushTimers()
      emit(harness, "bestmove e2e4")

      expect(harness.stockfish.commands.at(-2)).toBe(
        `position fen ${AFTER_E4_FEN}`
      )
      expect(harness.current.engine.state.evaluation).toBeNull()
      expect(harness.current.engine.state.pvLines).toEqual([])
    })

    it("pauses in a hidden tab and resumes when visible", () => {
      let hidden = false
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => hidden,
      })
      const harness = renderEngineHarness()
      startEngine(harness)

      hidden = true
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"))
      })
      expect(harness.stockfish.commands.at(-1)).toBe("stop")
      emit(harness, "info depth 9 multipv 1 score cp 25 pv e2e4")
      emit(harness, "bestmove e2e4")

      hidden = false
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"))
      })
      expect(harness.stockfish.commands.slice(-2)).toEqual([
        `position fen ${START_FEN}`,
        "go depth 22 movetime 12000",
      ])
    })
  })

  describe("failures", () => {
    it("reports a worker that fails while loading", () => {
      const harness = renderEngineHarness()
      act(() => {
        harness.current.worker.start()
      })
      act(() => {
        harness.stockfish.crash("wasm fetch failed")
      })

      expect(harness.current.engine.state.error).toBe("errors.engineLoadFailed")
      expect(harness.current.worker.status).toBe("idle")
    })

    it("reports an engine that never becomes ready", () => {
      const harness = renderEngineHarness()
      act(() => {
        harness.current.worker.start()
      })
      emit(harness, "uciok")
      act(() => {
        vi.advanceTimersByTime(20_000)
      })

      expect(harness.current.engine.state.error).toBe("errors.engineLoadFailed")
    })

    it("clears the previous evaluation as soon as the position changes", () => {
      const harness = renderEngineHarness()
      startEngine(harness)
      emit(harness, "info depth 12 multipv 1 score cp 80 pv e2e4")
      emit(harness, "info depth 12 multipv 2 score cp 20 pv d2d4")
      expect(harness.current.engine.state.evaluation).toEqual({
        type: "cp",
        value: 80,
      })
      expect(harness.current.engine.state.pvLines).toHaveLength(2)

      act(() => {
        harness.current.game.setPositionFromFen(AFTER_E4_FEN)
      })

      expect(harness.current.engine.state.evaluation).toBeNull()
      expect(harness.current.engine.state.pvLines).toEqual([])
      emit(harness, "info depth 20 multipv 1 score cp 400 pv d2d4")
      expect(harness.current.engine.state.evaluation).toBeNull()
      expect(harness.current.engine.state.pvLines).toEqual([])
    })

    it("reports a worker that ignores stop, then searches the new position", () => {
      const harness = renderEngineHarness()
      startEngine(harness)
      emit(harness, "info depth 12 multipv 1 score cp 40 pv e2e4")

      act(() => {
        harness.current.game.setPositionFromFen(AFTER_E4_FEN)
      })
      expect(harness.current.engine.state.evaluation).toBeNull()
      act(() => {
        vi.advanceTimersByTime(150)
      })
      expect(harness.stockfish.commands.at(-1)).toBe("stop")
      expect(harness.current.engine.state.error).toBeNull()

      act(() => {
        vi.advanceTimersByTime(STOP_TIMEOUT_MS - 1)
      })
      expect(harness.current.engine.state.error).toBeNull()
      act(() => {
        vi.advanceTimersByTime(1)
      })

      expect(harness.current.engine.state.error).toBe("errors.engineCrashed")
      expect(harness.current.engine.state.evaluation).toBeNull()
      expect(FakeStockfish.instances).toHaveLength(1)

      act(() => {
        harness.current.worker.stop()
        harness.current.worker.start()
      })
      expect(FakeStockfish.instances).toHaveLength(2)
      const next = FakeStockfish.instances[1]!
      act(() => {
        next.emit("uciok")
      })
      act(() => {
        next.emit("readyok")
      })
      expect(next.commands).toContain(`position fen ${AFTER_E4_FEN}`)
      emit(harness, "info depth 12 multipv 1 score cp -30 pv e7e5")
      emit(harness, "bestmove e7e5")

      expect(harness.current.engine.state.error).toBeNull()
      expect(harness.current.engine.state.evaluation).toEqual({
        type: "cp",
        value: 30,
      })
    })

    it("reports a crash after the engine was running", () => {
      const harness = renderEngineHarness()
      startEngine(harness)
      act(() => {
        harness.stockfish.crash("RuntimeError: unreachable")
      })

      expect(harness.current.engine.state.error).toBe("errors.engineCrashed")
      expect(harness.current.engine.state.isAnalyzing).toBe(false)
    })

    it("starts a new worker on the next position after a crash", () => {
      const harness = renderEngineHarness()
      startEngine(harness)
      act(() => {
        harness.stockfish.crash("RuntimeError: unreachable")
      })
      expect(FakeStockfish.instances).toHaveLength(1)

      act(() => {
        harness.current.game.setPositionFromFen(AFTER_E4_FEN)
      })
      flushTimers()
      expect(FakeStockfish.instances).toHaveLength(2)
      const next = FakeStockfish.instances[1]!
      act(() => {
        next.emit("uciok")
      })
      act(() => {
        next.emit("readyok")
      })

      expect(harness.current.engine.state.error).toBeNull()
      expect(next.commands).toContain(`position fen ${AFTER_E4_FEN}`)
      expect(next.commands.at(-1)).toBe("go depth 22 movetime 12000")
    })

    describe("while the replacement engine starts", () => {
      function crashAfterStart() {
        const harness = renderEngineHarness()
        startEngine(harness)
        emit(harness, "info depth 12 multipv 1 score cp 30 pv e2e4")
        act(() => {
          harness.stockfish.crash("RuntimeError: unreachable")
        })
        return harness
      }

      function play(
        harness: ReturnType<typeof renderEngineHarness>,
        from: string,
        to: string
      ) {
        act(() => {
          harness.current.game.makeMove(from, to)
        })
        flushTimers()
      }

      const searched = (worker: FakeStockfish) =>
        worker.commands.filter((command) => command.startsWith("position"))

      it("keeps one worker and searches only the last position", () => {
        const harness = crashAfterStart()
        play(harness, "e2", "e4")
        play(harness, "e7", "e5")
        play(harness, "g1", "f3")

        expect(FakeStockfish.instances).toHaveLength(2)
        emit(harness, "uciok")
        emit(harness, "readyok")

        const { fen } = harness.current.game.state
        expect(FakeStockfish.instances).toHaveLength(2)
        expect(searched(harness.stockfish)).toEqual([`position fen ${fen}`])
        expect(harness.current.engine.state.error).toBeNull()
        expect(harness.current.engine.state.isAnalyzing).toBe(true)
      })

      it("starts in a hidden tab and searches once it is visible", () => {
        const harness = crashAfterStart()
        play(harness, "e2", "e4")
        const setHidden = (hidden: boolean) =>
          act(() => {
            Object.defineProperty(document, "hidden", {
              configurable: true,
              value: hidden,
            })
            document.dispatchEvent(new Event("visibilitychange"))
          })

        setHidden(true)
        emit(harness, "uciok")
        emit(harness, "readyok")
        expect(searched(harness.stockfish)).toEqual([])
        setHidden(false)

        expect(FakeStockfish.instances).toHaveLength(2)
        expect(searched(harness.stockfish)).toEqual([
          `position fen ${AFTER_E4_FEN}`,
        ])
      })

      it("does not rate a move the engine has not scored", () => {
        const harness = crashAfterStart()
        play(harness, "e2", "e4")
        play(harness, "e7", "e5")

        // The search of 1. e4 was dropped before it had a result.
        expect(harness.current.game.state.history[0]).toMatchObject({
          classification: null,
          scoreBefore: null,
          scoreAfter: null,
        })

        emit(harness, "uciok")
        emit(harness, "readyok")
        emit(harness, "info depth 12 multipv 1 score cp 900 pv g1f3")
        emit(harness, "bestmove g1f3")

        // The only earlier score belongs to the start, not to 1. e4.
        expect(harness.current.game.state.history[1]).toMatchObject({
          classification: null,
          scoreBefore: null,
          scoreAfter: { type: "cp", value: 900 },
        })
      })

      it("rates the move after a return to its position", () => {
        const harness = crashAfterStart()
        play(harness, "e2", "e4")
        act(() => {
          harness.current.game.stepBack()
        })
        flushTimers()
        expect(harness.current.game.state.history[0]?.scoreAfter).toBeNull()

        act(() => {
          harness.current.game.stepForward()
        })
        flushTimers()
        emit(harness, "uciok")
        emit(harness, "readyok")
        emit(harness, "info depth 12 multipv 1 score cp -25 pv e7e5")
        emit(harness, "bestmove e7e5")

        const [move] = harness.current.game.state.history
        expect(move?.scoreAfter).toEqual({ type: "cp", value: 25 })
        expect(move?.classification).not.toBeNull()
      })
    })

    it("restarts the engine on retry and clears the error once ready", () => {
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <GameProvider>
          <EngineProvider>
            <UIProvider>
              <EngineConnector />
              {children}
            </UIProvider>
          </EngineProvider>
        </GameProvider>
      )
      const { result } = renderHook(
        () => ({ engine: useEngineContext(), ui: useUIContext() }),
        { wrapper }
      )

      act(() => {
        result.current.ui.dispatch({ type: "UI_TOGGLE_ENGINE" })
      })
      act(() => {
        FakeStockfish.instances.at(-1)!.crash("boom")
      })
      expect(result.current.engine.state.error).toBe("errors.engineLoadFailed")

      act(() => {
        result.current.engine.dispatch({ type: "ENGINE_RETRY_REQUEST" })
      })
      expect(FakeStockfish.instances).toHaveLength(2)
      // The message stays until the new engine is actually ready.
      expect(result.current.engine.state.error).toBe("errors.engineLoadFailed")

      act(() => {
        FakeStockfish.instances[1]!.emit("uciok")
      })
      act(() => {
        FakeStockfish.instances[1]!.emit("readyok")
      })
      expect(result.current.engine.state.error).toBeNull()
    })
  })
})
