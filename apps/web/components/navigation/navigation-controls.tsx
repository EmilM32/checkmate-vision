"use client"

import { useCallback } from "react"
import { Button } from "@workspace/ui/components/button"
import {
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
} from "lucide-react"

import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"

const navButtonClass =
  "size-11 pointer-coarse:hover:!bg-transparent focus-visible:!border-foreground focus-visible:!shadow-[0_0_0_3px_var(--foreground)]"

export function NavigationControls() {
  const { t } = useI18n()
  const { state, goToMove, stepForward, stepBack, goToEnd } = useGame()

  // Inside a variation the arrows walk the variation; its first move steps
  // back to the main line.
  const inVariation = state.variation !== null && state.variationIndex !== null
  const atStart = !inVariation && state.currentMoveIndex === 0
  const atEnd = inVariation
    ? state.variationIndex === state.variation!.moves.length
    : state.currentMoveIndex === state.history.length

  // Game analysis runs in its own workers, so browsing does not cancel it.
  const goFirst = useCallback(() => goToMove(0), [goToMove])
  const goPrev = stepBack
  const goNext = stepForward
  const goLast = goToEnd

  const items = [
    {
      label: t("navigation.first"),
      icon: ChevronsLeft,
      disabled: atStart,
      onClick: goFirst,
    },
    {
      label: t("navigation.previous"),
      icon: ChevronLeft,
      disabled: atStart,
      onClick: goPrev,
    },
    {
      label: t("navigation.next"),
      icon: ChevronRight,
      disabled: atEnd,
      onClick: goNext,
    },
    {
      label: t("navigation.last"),
      icon: ChevronsRight,
      disabled: atEnd,
      onClick: goLast,
    },
  ]

  return (
    <div className="flex items-center gap-2 lg:gap-1">
      {items.map(({ label, icon: Icon, disabled, onClick }) => (
        <Button
          key={label}
          type="button"
          variant="ghost"
          size="icon"
          className={navButtonClass}
          disabled={disabled}
          onClick={onClick}
          aria-label={label}
          title={label}
        >
          <Icon className="size-5" />
        </Button>
      ))}
    </div>
  )
}
