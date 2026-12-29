"use client"

import type { RefObject } from "react"
import { Undo2 } from "lucide-react"
import { Button } from "@workspace/ui/components/button"

import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"

/** Brings back a variation that one of the known moves replaced. */
export function VariationUndo({
  returnFocusRef,
}: {
  returnFocusRef: RefObject<HTMLElement | null>
}) {
  const { t } = useI18n()
  const { canRestoreVariation, restoreReplacedVariation } = useGame()

  return (
    <div className="flex shrink-0 items-center gap-2">
      <span role="status" className="text-sm text-muted-foreground">
        {canRestoreVariation ? t("opening.variationReplaced") : null}
      </span>
      {canRestoreVariation ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="-my-1 h-11 px-2.5 lg:h-7 lg:pointer-coarse:h-11"
          onClick={() => {
            // The button can go away, so keep the focus by the board.
            returnFocusRef.current?.focus({ preventScroll: true })
            restoreReplacedVariation()
          }}
        >
          <Undo2 aria-hidden="true" />
          {t("opening.undo")}
        </Button>
      ) : null}
    </div>
  )
}
