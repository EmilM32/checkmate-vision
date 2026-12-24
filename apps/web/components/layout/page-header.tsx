"use client"

import { ThemeToggle } from "@/components/layout/theme-toggle"
import { useI18n } from "@/hooks/use-i18n"
import { useUI } from "@/hooks/use-ui"

export function PageHeader() {
  const { t } = useI18n()
  const { state: uiState } = useUI()

  return (
    <header className="flex h-11 max-h-14 shrink-0 items-center gap-2 lg:hidden">
      <h1 className="shrink-0 font-heading text-sm leading-none font-semibold tracking-tight text-foreground">
        CheckMate Vision
      </h1>
      {/* The mode is switched in the toolbar menu. */}
      {uiState.guessMode ? (
        <span
          data-testid="practice-badge"
          className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-foreground"
        >
          {t("toolbar.guess")}
        </span>
      ) : null}
      <ThemeToggle className="ml-auto" />
    </header>
  )
}
