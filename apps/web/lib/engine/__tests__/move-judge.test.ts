import { Chess } from "chess.js"
import { describe, expect, it, vi } from "vitest"

import { MoveJudge } from "@/lib/engine/move-judge"
import type { UciEngine } from "@/lib/engine/uci-engine"

const START = new Chess().fen()
const after = (san: string) => new Chess().move(san).after

/** Scores in centipawns by position, 30 for any other. */
function fakeEngine(scores: Record<string, number>) {
  const engine = {
    search: vi.fn(async (fen: string) => {
      const score = { type: "cp", value: scores[fen] ?? 30 }
      return {
        scores: { 1: score, 2: null, 3: null },
        lines: [{ id: 1, score, pv: ["e2e4"] }],
        depth: 10,
      }
    }),
    terminate: vi.fn(),
  }
  return engine as typeof engine & UciEngine
}

describe("MoveJudge", () => {
  it("tells a good move from a mistake with one engine", async () => {
    const engine = fakeEngine({ [after("g4")]: -400 })
    const start = vi.fn(async () => engine)
    const judge = new MoveJudge(start)

    expect(await judge.isGood(START, after("a3"))).toBe(true)
    expect(await judge.isGood(START, after("g4"))).toBe(false)
    expect(start).toHaveBeenCalledTimes(1)
  })

  it("leaves out a move that a later one replaced", async () => {
    const judge = new MoveJudge(async () => fakeEngine({}))
    const first = judge.isGood(START, after("a3"))
    const second = judge.isGood(START, after("h3"))

    expect(await first).toBeNull()
    expect(await second).toBe(true)
  })

  it("has no verdict without an engine, and tries again", async () => {
    const start = vi
      .fn<() => Promise<UciEngine>>()
      .mockRejectedValueOnce(new Error("no engine"))
      .mockResolvedValueOnce(fakeEngine({}))
    const judge = new MoveJudge(start)

    expect(await judge.isGood(START, after("a3"))).toBeNull()
    expect(await judge.isGood(START, after("a3"))).toBe(true)
  })

  it("shuts the engine down", async () => {
    const engine = fakeEngine({})
    const judge = new MoveJudge(async () => engine)
    await judge.isGood(START, after("a3"))
    judge.close()

    await vi.waitFor(() => expect(engine.terminate).toHaveBeenCalled())
    expect(await judge.isGood(START, after("a3"))).toBeNull()
  })
})
