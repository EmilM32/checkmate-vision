import React from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@workspace/ui/components/tooltip"

import { Toolbar } from "@/components/layout/toolbar"

const dispatch = vi.fn()
const revealAnalysis = vi.fn()
const concealAnalysis = vi.fn()
const setLocale = vi.fn()

let uiState = {
  showHeatmap: true,
  heatmapMode: "net" as const,
  showInfluenceTrace: true,
  selectedInfluenceSquare: null as string | null,
  showArrows: true,
  guessMode: false,
  boardFlipped: false,
  showEvalChart: false,
}

let engineState = {
  guessRevealed: false,
}

vi.mock("@/hooks/use-ui", () => ({
  useUI: () => ({
    state: uiState,
    dispatch,
  }),
}))

vi.mock("@/hooks/use-engine", () => ({
  useEngine: () => ({
    state: engineState,
    revealAnalysis,
    concealAnalysis,
  }),
}))

vi.mock("@/hooks/use-i18n", () => ({
  useI18n: () => ({
    locale: "en",
    setLocale,
    isSwitchingLocale: false,
    t: (key: string) => {
      const dictionary: Record<string, string> = {
        "toolbar.heatmap": "Heatmap",
        "toolbar.arrows": "Arrows",
        "toolbar.guess": "Guess",
        "toolbar.chart": "Chart",
        "toolbar.export": "Download board image",
        "toolbar.flip": "Flip",
        "common.reveal": "Reveal",
        "common.new": "New",
        "language.label": "Language",
        "language.pl": "Polski",
        "language.en": "English",
        "toolbar.more": "More options",
        "toolbar.practiceMode": "Practice mode",
        "toolbar.moveInput": "Move field",
        "heatmap.modeSplitMenu": "Split, e.g. 3:1",
        "heatmap.modeNetShort": "NET",
        "heatmap.modeSplitShort": "SPLIT",
        "heatmap.modeToggle": "Switch heatmap mode",
      }

      return dictionary[key] ?? key
    },
  }),
}))

const onMoveInputOpenChange = vi.fn()
const onExport = vi.fn()

function renderToolbar({ compact = false } = {}) {
  render(
    <TooltipProvider>
      <Toolbar
        onExport={onExport}
        onNewAnalysis={vi.fn()}
        compact={compact}
        moveInput={{
          open: false,
          onOpenChange: onMoveInputOpenChange,
          ref: { current: null },
        }}
      />
    </TooltipProvider>
  )
}

function openMenu() {
  fireEvent.keyDown(screen.getByRole("button", { name: "More options" }), {
    key: "Enter",
  })
}

describe("Toolbar", () => {
  afterEach(() => {
    cleanup()
  })

  beforeEach(() => {
    dispatch.mockReset()
    revealAnalysis.mockReset()
    concealAnalysis.mockReset()
    setLocale.mockReset()
    onMoveInputOpenChange.mockReset()
    onExport.mockReset()
    uiState = {
      showHeatmap: true,
      heatmapMode: "net",
      showInfluenceTrace: true,
      selectedInfluenceSquare: null,
      showArrows: true,
      guessMode: false,
      boardFlipped: false,
      showEvalChart: false,
    }
    engineState = {
      guessRevealed: false,
    }
  })

  it("shows heatmap mode switch while heatmap is enabled", () => {
    renderToolbar()

    expect(screen.getByRole("button", { name: "NET" })).toBeTruthy()
  })

  it("cycles heatmap mode from net to split", () => {
    renderToolbar()

    fireEvent.click(screen.getByRole("button", { name: "NET" }))

    expect(dispatch).toHaveBeenCalledWith({
      type: "UI_SET_HEATMAP_MODE",
      payload: "split",
    })
  })

  it("switches the language from the More options menu", () => {
    renderToolbar()
    fireEvent.keyDown(screen.getByRole("button", { name: "More options" }), {
      key: "Enter",
    })

    expect(screen.getByRole("group", { name: "Language" })).toBeTruthy()
    const current = screen.getByRole("menuitemradio", { name: "English" })
    expect(current.getAttribute("aria-checked")).toBe("true")
    const other = screen.getByRole("menuitemradio", { name: "Polski" })
    expect(other.getAttribute("aria-checked")).toBe("false")
    expect(other.getAttribute("lang")).toBe("pl")

    fireEvent.click(other)

    expect(setLocale).toHaveBeenCalledWith("pl")
    expect(screen.queryByRole("menu")).toBeNull()
  })

  it("hides heatmap mode switch when heatmap overlay is disabled", () => {
    uiState = {
      ...uiState,
      showHeatmap: false,
    }

    renderToolbar()

    expect(screen.queryByRole("button", { name: "NET" })).toBeNull()
  })

  it("keeps the mode and the heatmap labels out of the wide menu", () => {
    renderToolbar()
    openMenu()

    expect(
      screen.queryByRole("menuitemcheckbox", { name: "Practice mode" })
    ).toBeNull()
    expect(screen.queryByRole("group", { name: "Heatmap" })).toBeNull()
  })

  it("has the heatmap mode in the compact menu, not in the row", () => {
    renderToolbar({ compact: true })
    expect(screen.queryByRole("button", { name: "NET" })).toBeNull()

    openMenu()
    fireEvent.click(
      screen.getByRole("menuitemradio", { name: "Split, e.g. 3:1" })
    )

    expect(dispatch).toHaveBeenCalledExactlyOnceWith({
      type: "UI_SET_HEATMAP_MODE",
      payload: "split",
    })
  })

  it.each([false, true])(
    "has the board image in the menu, not in the row (compact: %s)",
    (compact) => {
      renderToolbar({ compact })
      expect(
        screen.queryByRole("button", { name: "Download board image" })
      ).toBeNull()

      openMenu()
      fireEvent.click(
        screen.getByRole("menuitem", { name: "Download board image" })
      )

      expect(onExport).toHaveBeenCalledOnce()
    }
  )

  it("starts practice from the compact menu with the answers hidden", () => {
    renderToolbar({ compact: true })
    openMenu()
    fireEvent.click(
      screen.getByRole("menuitemcheckbox", { name: "Practice mode" })
    )

    expect(concealAnalysis).toHaveBeenCalledOnce()
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({
      type: "UI_TOGGLE_GUESS_MODE",
    })
  })

  it.each([false, true])(
    "opens the move field from the menu (compact: %s)",
    (compact) => {
      renderToolbar({ compact })
      openMenu()
      fireEvent.click(
        screen.getByRole("menuitemcheckbox", { name: "Move field" })
      )

      expect(onMoveInputOpenChange).toHaveBeenCalledExactlyOnceWith(true)
    }
  )
})
