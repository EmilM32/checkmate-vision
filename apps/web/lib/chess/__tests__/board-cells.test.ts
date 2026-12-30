import { DEFAULT_POSITION } from "chess.js"
import { describe, expect, it } from "vitest"

import { getBoardCells, stepSquare } from "@/lib/chess/board-cells"

describe("getBoardCells", () => {
  it("starts at the top left of the board on the screen", () => {
    const white = getBoardCells(DEFAULT_POSITION, false)
    expect(white[0]![0]).toEqual({ square: "a8", piece: "br" })
    expect(white[7]![4]).toEqual({ square: "e1", piece: "wk" })
    expect(white[4]![4]).toEqual({ square: "e4", piece: null })

    const black = getBoardCells(DEFAULT_POSITION, true)
    expect(black[0]![0]).toEqual({ square: "h1", piece: "wr" })
    expect(black[7]![3]).toEqual({ square: "e8", piece: "bk" })
  })
})

describe("stepSquare", () => {
  it("goes the way the arrow points on the screen", () => {
    expect(stepSquare("e2", "ArrowUp", false)).toBe("e3")
    expect(stepSquare("e2", "ArrowRight", false)).toBe("f2")
    expect(stepSquare("e7", "ArrowUp", true)).toBe("e6")
    expect(stepSquare("e7", "ArrowRight", true)).toBe("d7")
  })

  it("stops at the edge", () => {
    expect(stepSquare("a1", "ArrowLeft", false)).toBe("a1")
    expect(stepSquare("a1", "ArrowDown", false)).toBe("a1")
    expect(stepSquare("a1", "ArrowRight", true)).toBe("a1")
    expect(stepSquare("h8", "ArrowUp", false)).toBe("h8")
  })

  it("leaves other keys alone", () => {
    expect(stepSquare("e2", "Home", false)).toBeNull()
    expect(stepSquare("e2", "e", false)).toBeNull()
  })
})
