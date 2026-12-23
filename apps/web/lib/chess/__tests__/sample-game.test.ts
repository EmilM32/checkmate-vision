import { describe, expect, it } from "vitest"

import { isSampleGameRequested } from "@/lib/chess/sample-game"

describe("isSampleGameRequested", () => {
  it("accepts sample=1 on its own and next to other parameters", () => {
    expect(isSampleGameRequested("?sample=1")).toBe(true)
    expect(isSampleGameRequested("?utm_source=portfolio&sample=1")).toBe(true)
  })

  it("ignores a missing parameter and any other value", () => {
    expect(isSampleGameRequested("")).toBe(false)
    expect(isSampleGameRequested("?sample")).toBe(false)
    expect(isSampleGameRequested("?sample=0")).toBe(false)
    expect(isSampleGameRequested("?example=1")).toBe(false)
  })
})
