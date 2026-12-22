import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { FakeStockfish } from "@/lib/engine/__tests__/fake-stockfish"
import {
  EngineFailure,
  STOP_TIMEOUT_MS,
  UciEngine,
} from "@/lib/engine/uci-engine"

const OPTIONS = { hashMb: 16, multiPv: 2, startTimeoutMs: 1_000 }
const LIMITS = { depth: 18, movetimeMs: 1_500 }
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
const BLACK_MATED =
  "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4"

async function startEngine() {
  const worker = new FakeStockfish()
  const started = UciEngine.start(() => worker, OPTIONS)
  worker.completeHandshake()
  return { worker, engine: await started }
}

describe("UciEngine", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("configures the engine during the handshake", async () => {
    const { worker } = await startEngine()

    expect(worker.commands).toEqual([
      "uci",
      "setoption name Hash value 16",
      "setoption name MultiPV value 2",
      "isready",
    ])
  })

  it("rejects when the engine never becomes ready", async () => {
    const worker = new FakeStockfish()
    const started = UciEngine.start(() => worker, OPTIONS)
    const assertion = expect(started).rejects.toMatchObject({ reason: "load" })

    vi.advanceTimersByTime(1_000)

    await assertion
    expect(worker.terminated).toBe(true)
  })

  it("rejects when the worker fails while loading", async () => {
    const worker = new FakeStockfish()
    const started = UciEngine.start(() => worker, OPTIONS)
    worker.crash("wasm fetch failed")

    await expect(started).rejects.toBeInstanceOf(EngineFailure)
    await expect(started).rejects.toMatchObject({ reason: "load" })
  })

  it("shuts down an engine that is still starting when aborted", async () => {
    const worker = new FakeStockfish()
    const controller = new AbortController()
    const started = UciEngine.start(() => worker, OPTIONS, controller.signal)

    controller.abort()

    await expect(started).rejects.toMatchObject({ reason: "terminated" })
    expect(worker.terminated).toBe(true)
  })

  it("searches a node budget on a cleared hash when asked", async () => {
    const { worker, engine } = await startEngine()

    const search = engine.search(AFTER_E4, {
      depth: 30,
      nodes: 500_000,
      fresh: true,
    })
    expect(worker.commands.slice(-3)).toEqual([
      "ucinewgame",
      `position fen ${AFTER_E4}`,
      "go depth 30 nodes 500000",
    ])
    worker.emit("info depth 12 multipv 1 score cp -30 pv e7e5")
    worker.emit("bestmove e7e5")
    await expect(search).resolves.toMatchObject({ depth: 12 })
  })

  it("returns line scores from White's perspective", async () => {
    const { worker, engine } = await startEngine()

    const search = engine.search(AFTER_E4, LIMITS)
    expect(worker.commands.slice(-2)).toEqual([
      `position fen ${AFTER_E4}`,
      "go depth 18 movetime 1500",
    ])
    worker.emit("info depth 18 multipv 1 score cp -30 pv e7e5")
    worker.emit("info depth 18 multipv 2 score cp -45 pv c7c5")
    worker.emit("bestmove e7e5")

    await expect(search).resolves.toEqual({
      scores: {
        1: { type: "cp", value: 30 },
        2: { type: "cp", value: 45 },
        3: null,
      },
      lines: [
        { id: 1, score: { type: "cp", value: 30 }, pv: ["e7e5"] },
        { id: 2, score: { type: "cp", value: 45 }, pv: ["c7c5"] },
      ],
      depth: 18,
    })
  })

  it("answers positions without legal moves without the engine", async () => {
    const { worker, engine } = await startEngine()
    const commandCount = worker.commands.length

    await expect(engine.search(BLACK_MATED, LIMITS)).resolves.toEqual({
      scores: { 1: { type: "mate", value: 0 }, 2: null, 3: null },
      lines: [],
      depth: 0,
    })
    expect(worker.commands).toHaveLength(commandCount)
  })

  it("stops a search, which still resolves with what it found", async () => {
    const { worker, engine } = await startEngine()

    const search = engine.search(AFTER_E4, LIMITS)
    worker.emit("info depth 9 multipv 1 score cp -20 pv e7e5")
    engine.stop()
    expect(worker.commands.at(-1)).toBe("stop")
    worker.emit("bestmove e7e5")

    await expect(search).resolves.toMatchObject({
      scores: { 1: { type: "cp", value: 20 } },
    })
  })

  it("rejects the running search when the worker crashes", async () => {
    const { worker, engine } = await startEngine()

    const search = engine.search(AFTER_E4, LIMITS)
    worker.crash("RuntimeError: unreachable")

    await expect(search).rejects.toMatchObject({ reason: "crash" })
    expect(worker.terminated).toBe(true)
  })

  it("streams info lines from White's perspective and stays silent until it fails", async () => {
    const { worker, engine } = await startEngine()
    const infos: { depth: number; score: unknown }[] = []
    let ready = 0
    const search = engine.search(AFTER_E4, LIMITS, {
      onInfo: (info) => infos.push({ depth: info.depth, score: info.score }),
      onReady: () => {
        ready += 1
      },
    })

    worker.emit("info depth 12 multipv 1 score cp -30 pv e7e5")
    expect(infos).toEqual([{ depth: 12, score: { type: "cp", value: 30 } }])
    expect(ready).toBe(0)
    worker.emit("bestmove e7e5")
    await expect(search).resolves.toMatchObject({ depth: 12 })
  })

  it("fails when stop is ignored", async () => {
    const { worker, engine } = await startEngine()
    const search = engine.search(AFTER_E4, LIMITS)
    worker.emit("info depth 8 multipv 1 score cp -10 pv e7e5")
    engine.stop()
    expect(worker.commands.at(-1)).toBe("stop")
    const rejected = expect(search).rejects.toMatchObject({ reason: "timeout" })

    await vi.advanceTimersByTimeAsync(STOP_TIMEOUT_MS)

    await rejected
    expect(worker.terminated).toBe(true)
  })

  it("rejects and terminates when go is not answered", async () => {
    const { worker, engine } = await startEngine()
    const search = engine.search(AFTER_E4, { ...LIMITS, goTimeoutMs: 1_000 })
    worker.emit("info depth 8 multipv 1 score cp -10 pv e7e5")
    const rejected = expect(search).rejects.toMatchObject({ reason: "timeout" })

    await vi.advanceTimersByTimeAsync(1_000)

    await rejected
    expect(worker.terminated).toBe(true)
    worker.emit("bestmove e7e5")
    await expect(search).rejects.toMatchObject({ reason: "timeout" })
  })

  it("builds a new worker after a crash and searches again", async () => {
    const workers: FakeStockfish[] = []
    const started = UciEngine.start(() => {
      const worker = new FakeStockfish()
      workers.push(worker)
      return worker
    }, OPTIONS)
    workers[0]!.completeHandshake()
    const engine = await started
    let ready = 0

    const crashed = engine.search(AFTER_E4, LIMITS)
    workers[0]!.crash("RuntimeError: unreachable")
    await expect(crashed).rejects.toMatchObject({ reason: "crash" })

    const next = engine.search(AFTER_E4, LIMITS, {
      onReady: () => {
        ready += 1
      },
    })
    expect(workers).toHaveLength(2)
    expect(workers[0]!.terminated).toBe(true)
    workers[1]!.completeHandshake()
    await vi.advanceTimersByTimeAsync(0)
    expect(ready).toBe(1)
    expect(workers[1]!.commands.at(-1)).toMatch(/^go /)
    workers[1]!.emit("info depth 14 multipv 1 score cp -25 pv e7e5")
    workers[1]!.emit("bestmove e7e5")

    await expect(next).resolves.toMatchObject({
      depth: 14,
      scores: { 1: { type: "cp", value: 25 } },
    })
  })

  it("swaps the waiting search while a new worker starts", async () => {
    const workers: FakeStockfish[] = []
    const started = UciEngine.start(() => {
      const worker = new FakeStockfish()
      workers.push(worker)
      return worker
    }, OPTIONS)
    workers[0]!.completeHandshake()
    const engine = await started
    workers[0]!.crash("RuntimeError: unreachable")

    const dropped = engine.search(START, LIMITS)
    await expect(engine.search(AFTER_E4, LIMITS)).rejects.toThrow(
      "one search at a time"
    )
    engine.stop()
    await expect(dropped).resolves.toMatchObject({ lines: [], depth: 0 })
    const next = engine.search(AFTER_E4, LIMITS)

    expect(workers).toHaveLength(2)
    expect(workers[1]!.terminated).toBe(false)
    workers[1]!.completeHandshake()
    expect(workers[1]!.commands).not.toContain(`position fen ${START}`)
    expect(workers[1]!.lastPosition).toBe(AFTER_E4)
    workers[1]!.emit("info depth 14 multipv 1 score cp -25 pv e7e5")
    workers[1]!.emit("bestmove e7e5")
    await expect(next).resolves.toMatchObject({ depth: 14 })
  })

  it("does not search after it was terminated", async () => {
    const { worker, engine } = await startEngine()
    engine.terminate()
    expect(worker.terminated).toBe(true)
    await expect(engine.search(AFTER_E4, LIMITS)).rejects.toMatchObject({
      reason: "terminated",
    })
  })
})
