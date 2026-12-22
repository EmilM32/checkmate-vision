import React from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MoveInput } from "@/components/board/move-input"

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
const PROMOTION = "7k/4P3/8/8/8/8/8/K7 w - - 0 1"

const makeMove = vi.fn()
let fen = START

vi.mock("@/hooks/use-game", () => ({
  useGame: () => ({ state: { fen }, makeMove }),
}))

vi.mock("@/hooks/use-i18n", () => ({
  useI18n: () => ({
    t: (key: string, values?: { move?: string }) =>
      values?.move ? `${key} ${values.move}` : key,
  }),
}))

function type(text: string) {
  const field = screen.getByLabelText<HTMLInputElement>("moveInput.label")
  field.focus()
  fireEvent.change(field, { target: { value: text } })
  fireEvent.submit(field.form!)
  return field
}

describe("MoveInput", () => {
  afterEach(cleanup)

  beforeEach(() => {
    fen = START
    makeMove.mockReset()
    makeMove.mockReturnValue(true)
  })

  it("plays the move, clears the field and keeps the focus", () => {
    render(<MoveInput />)
    const field = type("Sf3")
    expect(makeMove).toHaveBeenCalledExactlyOnceWith("g1", "f3", undefined, fen)
    expect(field.value).toBe("")
    expect(document.activeElement).toBe(field)
  })

  it("passes the promotion piece", () => {
    fen = PROMOTION
    render(<MoveInput />)
    type("e8=H")
    expect(makeMove).toHaveBeenCalledExactlyOnceWith("e7", "e8", "q", fen)
  })

  it("keeps a wrong move in the field and says so politely", () => {
    render(<MoveInput />)
    const field = type("Hh4")
    const message = screen.getByText("moveInput.illegal Hh4")
    expect(message.getAttribute("aria-live")).toBe("polite")
    expect(field.getAttribute("aria-describedby")).toBe(message.id)
    expect(field.getAttribute("aria-invalid")).toBe("true")
    expect(field.value).toBe("Hh4")
    expect(makeMove).not.toHaveBeenCalled()

    fireEvent.change(field, { target: { value: "Hh" } })
    expect(message.textContent).toBe("")
    expect(field.getAttribute("aria-invalid")).toBeNull()
  })

  it("asks for the promotion piece", () => {
    fen = PROMOTION
    render(<MoveInput />)
    type("e8")
    expect(screen.getByText("moveInput.promotion e8")).toBeTruthy()
  })

  it("drops the message when the position changes", () => {
    const { rerender } = render(<MoveInput />)
    type("Hh4")
    fen = PROMOTION
    rerender(<MoveInput />)
    expect(screen.queryByText("moveInput.illegal Hh4")).toBeNull()
  })

  it("ignores Enter in an empty field", () => {
    render(<MoveInput />)
    type("  ")
    expect(makeMove).not.toHaveBeenCalled()
    expect(screen.queryByText(/moveInput\.illegal/)).toBeNull()
  })
})
