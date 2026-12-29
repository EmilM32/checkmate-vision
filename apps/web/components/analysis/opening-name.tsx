"use client"

import { useRef } from "react"

import { LoadError } from "@/components/layout/load-error"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { useOpeningLines } from "@/hooks/use-opening-lines"
import { isEmptyBoard } from "@/lib/chess/game-line"
import { getOpeningName } from "@/lib/chess/opening-names"

/** The opening on the board: its ECO code, family and variation. */
export function OpeningName() {
  const { t, locale } = useI18n()
  const { state } = useGame()
  const { lines, shown, failed, retry } = useOpeningLines()
  const areaRef = useRef<HTMLDivElement>(null)

  if (isEmptyBoard(state)) return null
  // A set-up position can be far from any opening.
  if (lines && !lines.game.opening && !lines.variation?.opening) return null

  const opening = shown?.opening
  const name = opening ? getOpeningName(opening.name, locale) : null

  return (
    // One height for every name, so the list below does not move on a step.
    <div
      ref={areaRef}
      role="group"
      aria-label={t("opening.label")}
      tabIndex={-1}
      data-testid="opening-name"
      className="min-h-13 shrink-0 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring"
    >
      {failed ? (
        <LoadError
          message={t("opening.loadFailed")}
          onRetry={() => {
            // The button goes away, so keep the focus in this place.
            areaRef.current?.focus({ preventScroll: true })
            retry()
          }}
        />
      ) : name ? (
        <>
          <div className="flex items-center gap-2">
            <p
              className="min-w-0 truncate text-sm leading-5 font-semibold text-foreground"
              lang={name.translated ? undefined : "en"}
              title={name.family}
            >
              {name.family}
            </p>
            <span className="shrink-0 rounded bg-muted px-1.5 font-mono text-xs leading-5 text-foreground">
              {opening?.eco}
            </span>
          </div>
          {name.variation ? (
            <p
              className="line-clamp-2 text-xs leading-4 text-muted-foreground"
              lang="en"
              title={name.variation}
            >
              {name.variation}
            </p>
          ) : null}
        </>
      ) : lines ? (
        <p className="text-sm leading-5 text-muted-foreground">
          {t("opening.unnamed")}
        </p>
      ) : null}
    </div>
  )
}
