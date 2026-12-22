"use client"

import { useI18n } from "@/hooks/use-i18n"
import { useUI } from "@/hooks/use-ui"

/** How to read the heatmap; shown in the help popover. */
export function HeatmapLegend() {
  const { state: uiState } = useUI()
  const { t } = useI18n()

  const modeLabel =
    uiState.heatmapMode === "net"
      ? t("heatmap.modeNet")
      : t("heatmap.modeSplit")
  const modeHint =
    uiState.heatmapMode === "net"
      ? t("heatmap.netHint")
      : t("heatmap.splitHint")
  const modeExample =
    uiState.heatmapMode === "net"
      ? t("heatmap.netExample")
      : t("heatmap.splitExample")

  return (
    <div className="text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-foreground">
          {t("toolbar.heatmap")}
        </span>
        <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {modeLabel}
        </span>
      </div>

      <p className="mt-1.5 leading-snug text-muted-foreground">{modeHint}</p>

      <div className="mt-2 rounded-md border border-border/60 bg-muted/25 p-2 text-sm leading-snug text-muted-foreground">
        <p className="font-semibold text-foreground">
          {t("heatmap.valueGuideTitle")}
        </p>
        <p className="mt-1">{t("heatmap.valueGuideBody")}</p>
        <p className="mt-1">
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
            +4:
          </span>{" "}
          {t("heatmap.valuePlusExample")}
        </p>
        <p className="mt-1">
          <span className="font-semibold text-red-700 dark:text-red-400">
            -5:
          </span>{" "}
          {t("heatmap.valueMinusExample")}
        </p>
        <p className="mt-1">{modeExample}</p>
      </div>

      <div className="mt-2 rounded-md border border-border/60 bg-muted/25 p-2 text-sm leading-snug text-muted-foreground">
        <p className="font-semibold text-foreground">
          {t("heatmap.traceTitle")}
        </p>
        <p className="mt-1">{t("heatmap.traceHint")}</p>
        <p className="mt-1">{t("heatmap.traceKeyboardHint")}</p>
      </div>
    </div>
  )
}
