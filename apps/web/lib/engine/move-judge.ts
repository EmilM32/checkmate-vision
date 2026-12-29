import { buildMoveAnalysis } from "@/lib/chess/move-analysis"
import { ENGINE_URL } from "@/lib/engine/engine-url"
import { UciEngine, type EngineWorker } from "@/lib/engine/uci-engine"

// Two searches of about half a second each: enough to tell a sound move from
// a mistake in an opening. The nodes make the verdict the same every time.
const SEARCH = { depth: 30, nodes: 200_000, fresh: true }

const GOOD = new Set(["brilliant", "great", "best", "good"])

function startEngine() {
  return UciEngine.start(
    () => new Worker(ENGINE_URL) as unknown as EngineWorker,
    { hashMb: 16, multiPv: 2, startTimeoutMs: 20_000 }
  )
}

/** Says whether single moves are good. The engine starts with the first one. */
export class MoveJudge {
  private engine: Promise<UciEngine> | null = null
  private last: Promise<unknown> = Promise.resolve()
  private latest = 0
  private closed = false

  constructor(private readonly start: () => Promise<UciEngine> = startEngine) {}

  /** Null when the engine failed, or when a later move took its place. */
  isGood(fenBefore: string, fenAfter: string): Promise<boolean | null> {
    const id = ++this.latest
    const isStale = () => this.closed || id !== this.latest
    // One search at a time.
    const verdict = this.last.then(async () => {
      if (isStale()) return null
      try {
        this.engine ??= this.start()
        const engine = await this.engine
        if (isStale()) return null
        const before = await engine.search(fenBefore, SEARCH)
        if (isStale()) return null
        const after = await engine.search(fenAfter, SEARCH)
        const { classification } = buildMoveAnalysis({
          fenBefore,
          fenAfter,
          linesBefore: before.lines,
          scoreAfter: after.scores[1],
        })
        return classification === null ? null : GOOD.has(classification)
      } catch {
        // The next move tries again with a new engine.
        this.engine?.then((engine) => engine.terminate()).catch(() => {})
        this.engine = null
        return null
      }
    })
    this.last = verdict
    return verdict
  }

  close() {
    this.closed = true
    this.engine?.then((engine) => engine.terminate()).catch(() => {})
  }
}
