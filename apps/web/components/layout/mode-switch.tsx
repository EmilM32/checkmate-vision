"use client"

import { useRef, type KeyboardEvent } from "react"

import { cn } from "@workspace/ui/lib/utils"

import { useI18n } from "@/hooks/use-i18n"
import { usePracticeMode } from "@/hooks/use-practice-mode"

const segmentFocus =
  "outline-none focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-ring"

export function ModeSwitch({ className }: { className?: string }) {
  const { t } = useI18n()
  const { practice, setPractice } = usePracticeMode()
  const analysisRef = useRef<HTMLButtonElement>(null)
  const practiceRef = useRef<HTMLButtonElement>(null)

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (
      event.key !== "ArrowLeft" &&
      event.key !== "ArrowRight" &&
      event.key !== "ArrowUp" &&
      event.key !== "ArrowDown"
    ) {
      return
    }
    event.preventDefault()
    const next = !practice
    setPractice(next)
    ;(next ? practiceRef : analysisRef).current?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={t("analysis.modeLabel")}
      className={cn(
        "relative grid h-9 grid-cols-2 rounded-lg bg-muted touch-or-narrow:h-11",
        className
      )}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-md border border-border bg-background transition-transform duration-200 ease-out motion-reduce:transition-none",
          practice && "translate-x-full"
        )}
      />
      <button
        ref={analysisRef}
        type="button"
        role="radio"
        aria-checked={!practice}
        tabIndex={practice ? -1 : 0}
        onClick={() => setPractice(false)}
        onKeyDown={onKeyDown}
        className={cn(
          "relative z-10 h-full rounded-md px-1 text-xs lg:px-2 lg:text-sm",
          segmentFocus,
          practice
            ? "font-medium text-muted-foreground [@media(hover:hover)_and_(pointer:fine)]:hover:text-foreground"
            : "font-semibold text-foreground"
        )}
      >
        {t("common.analysis")}
      </button>
      <button
        ref={practiceRef}
        type="button"
        role="radio"
        aria-checked={practice}
        tabIndex={practice ? 0 : -1}
        onClick={() => setPractice(true)}
        onKeyDown={onKeyDown}
        className={cn(
          "relative z-10 h-full rounded-md px-1 text-xs lg:px-2 lg:text-sm",
          segmentFocus,
          practice
            ? "font-semibold text-foreground"
            : "font-medium text-muted-foreground [@media(hover:hover)_and_(pointer:fine)]:hover:text-foreground"
        )}
      >
        {t("toolbar.guess")}
      </button>
    </div>
  )
}
