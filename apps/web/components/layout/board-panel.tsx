"use client"

import { useRef, type RefObject } from "react"

import { InteractiveChessboard } from "@/components/board/chessboard"
import { ArrowOverlay } from "@/components/board/arrow-overlay"
import { MoveBadge } from "@/components/board/move-badge"
import { LoadError } from "@/components/layout/load-error"
import { useI18n } from "@/hooks/use-i18n"
import { createLazyModule, useLazyModule } from "@/hooks/use-lazy-module"
import { useUI } from "@/hooks/use-ui"

// Off by default, so its code is downloaded when it is first switched on.
const heatmap = createLazyModule(
  () => import("@/components/board/heatmap-overlay")
)

type BoardPanelProps = {
  exportRef?: RefObject<HTMLElement | null>
}

// Kontener szachownicy z nakladkami (overlays).
// Overlaye sa renderowane absolutnie nad boardem (pointer-events: none).
export function BoardPanel({ exportRef }: BoardPanelProps) {
  const { t } = useI18n()
  const { state: uiState } = useUI()
  const { module, failed, retry } = useLazyModule(heatmap, uiState.showHeatmap)
  const heatmapAreaRef = useRef<HTMLDivElement>(null)

  return (
    <section
      ref={exportRef}
      className="[container-type:inline-size] relative w-full overflow-hidden"
    >
      <InteractiveChessboard />
      <div className="pointer-events-none absolute inset-0">
        {module ? <module.HeatmapOverlay /> : null}
        <ArrowOverlay />
        {module ? <module.InfluenceSummary /> : null}
        <MoveBadge />
        {uiState.showHeatmap ? (
          <div
            ref={heatmapAreaRef}
            role="group"
            aria-label={t("toolbar.heatmap")}
            tabIndex={-1}
            className="absolute inset-0 z-10 outline-none focus-visible:ring-3 focus-visible:ring-foreground focus-visible:ring-inset"
          >
            {failed ? (
              <div className="pointer-events-auto absolute inset-x-2 top-2 rounded-lg bg-background py-1 shadow-md ring-1 ring-foreground/10">
                <LoadError
                  message={t("heatmap.loadFailed")}
                  onRetry={() => {
                    // The button goes away, so keep the focus on the board.
                    heatmapAreaRef.current?.focus({ preventScroll: true })
                    retry()
                  }}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  )
}
