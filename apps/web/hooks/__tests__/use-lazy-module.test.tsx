import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { createLazyModule, useLazyModule } from "@/hooks/use-lazy-module"

afterEach(cleanup)

const settle = () => act(async () => {})

describe("useLazyModule", () => {
  it("downloads on first use and keeps the module when switched off", async () => {
    const load = vi.fn(async () => "code")
    const lazy = createLazyModule(load)
    const { result, rerender } = renderHook(
      ({ active }) => useLazyModule(lazy, active),
      { initialProps: { active: false } }
    )
    await settle()
    expect(load).not.toHaveBeenCalled()

    rerender({ active: true })
    expect(result.current.module).toBeNull()
    await settle()
    expect(result.current.module).toBe("code")

    rerender({ active: false })
    rerender({ active: true })
    await settle()
    expect(result.current.module).toBe("code")
    expect(load).toHaveBeenCalledTimes(1)
  })

  it("shares one download between two places", async () => {
    const load = vi.fn(async () => "code")
    const lazy = createLazyModule(load)
    const first = renderHook(() => useLazyModule(lazy, true))
    const second = renderHook(() => useLazyModule(lazy, true))
    await settle()

    expect(load).toHaveBeenCalledTimes(1)
    expect(first.result.current.module).toBe("code")
    expect(second.result.current.module).toBe("code")
  })

  it("reports a failed download and tries again on request", async () => {
    const load = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce("code")
    const lazy = createLazyModule(load)
    const { result } = renderHook(() => useLazyModule(lazy, true))
    await settle()
    expect(result.current).toMatchObject({ module: null, failed: true })

    act(() => result.current.retry())
    expect(result.current.failed).toBe(false)
    await settle()
    expect(result.current).toMatchObject({ module: "code", failed: false })
  })

  it("tries again when switched off and on after a failure", async () => {
    const load = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce("code")
    const lazy = createLazyModule(load)
    const { result, rerender } = renderHook(
      ({ active }) => useLazyModule(lazy, active),
      { initialProps: { active: true } }
    )
    await settle()
    expect(result.current.failed).toBe(true)

    rerender({ active: false })
    rerender({ active: true })
    await settle()
    expect(result.current.module).toBe("code")
  })
})
