import { useRef } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"

import { useReturnFocus } from "@/hooks/use-return-focus"

function Panel({ form }: { form: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useReturnFocus(ref)
  return (
    <>
      <div ref={ref} tabIndex={-1} data-testid="panel">
        {form ? <button>Load</button> : null}
        <button>Stay</button>
      </div>
      <button>Outside</button>
    </>
  )
}

const settle = () => act(() => new Promise((done) => setTimeout(done, 5)))
const button = (name: string) => screen.getByRole("button", { name })

describe("useReturnFocus", () => {
  afterEach(cleanup)

  it("focuses the panel when the focused control is removed", async () => {
    const view = render(<Panel form />)
    button("Load").focus()
    view.rerender(<Panel form={false} />)
    await settle()
    expect(document.activeElement).toBe(screen.getByTestId("panel"))
  })

  it("leaves focus that is somewhere else", async () => {
    const view = render(<Panel form />)
    button("Load").focus()
    button("Outside").focus()
    view.rerender(<Panel form={false} />)
    await settle()
    expect(document.activeElement).toBe(button("Outside"))
  })

  it("does not take focus the user had already dropped", async () => {
    const view = render(<Panel form />)
    button("Load").focus()
    button("Load").blur()
    await settle()
    view.rerender(<Panel form={false} />)
    await settle()
    expect(document.activeElement).toBe(document.body)
  })
})
