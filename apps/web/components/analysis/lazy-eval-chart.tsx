"use client"

import { useRef } from "react"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { LoadError } from "@/components/layout/load-error"
import { useI18n } from "@/hooks/use-i18n"
import { createLazyModule, useLazyModule } from "@/hooks/use-lazy-module"

// Recharts alone is about 100 KB gzipped.
const evalChart = createLazyModule(
  () => import("@/components/analysis/eval-chart")
)

/** The evaluation chart, downloaded when it is first shown. */
export function LazyEvalChart() {
  const { t } = useI18n()
  const { module, failed, retry } = useLazyModule(evalChart, true)
  const areaRef = useRef<HTMLDivElement>(null)

  return (
    <div
      ref={areaRef}
      role="group"
      aria-label={t("common.chart")}
      tabIndex={-1}
      className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      {module ? (
        <module.EvalChart />
      ) : (
        // Same frame as the chart, so nothing moves when it arrives.
        <div className="flex h-36 w-full min-w-0 items-center justify-center overflow-hidden rounded-lg border border-border/50 p-2">
          {failed ? (
            <LoadError
              message={t("analysis.chartLoadFailed")}
              onRetry={() => {
                // The button goes away, so keep the focus in this place.
                areaRef.current?.focus({ preventScroll: true })
                retry()
              }}
            />
          ) : (
            <Skeleton className="size-full" />
          )}
        </div>
      )}
    </div>
  )
}
