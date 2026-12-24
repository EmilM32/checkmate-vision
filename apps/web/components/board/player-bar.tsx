"use client"

import { useMemo } from "react"

import { CapturedPieces } from "@/components/board/captured-pieces"
import { getCurrentLine } from "@/context/game-context"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import {
  formatClock,
  getClockAt,
  getMaterialSummary,
} from "@/lib/chess/player-info"

export function PlayerBar({ color }: { color: "white" | "black" }) {
  const { t } = useI18n()
  const { state } = useGame()

  const material = useMemo(
    () => getMaterialSummary(state.initialFen, getCurrentLine(state)),
    [state]
  )
  const clock = getClockAt(
    state.history,
    state.currentMoveIndex,
    state.initialFen,
    color
  )

  const name =
    state.meta[color] ??
    (color === "white" ? t("common.white") : t("common.black"))
  const elo = color === "white" ? state.meta.whiteElo : state.meta.blackElo
  const { captured, advantage } = material[color]
  const isToMove = (state.turn === "w") === (color === "white")

  return (
    <div className="flex h-9 w-full items-center justify-between gap-2 px-1">
      <div className="flex min-w-0 items-center gap-2">
        <div
          aria-hidden="true"
          className={`size-5 shrink-0 rounded-full border border-border ${
            color === "white" ? "bg-zinc-100" : "bg-zinc-900"
          }`}
        />
        {/* When space runs out the rating wraps out of sight first, then
            the name is cut; the captured pieces always stay whole. */}
        <div className="flex h-5 min-w-0 flex-wrap items-center gap-x-2 overflow-hidden">
          <span className="max-w-full truncate text-sm leading-5 font-medium text-foreground">
            {name}
          </span>
          {elo ? (
            <span className="shrink-0 text-xs leading-5 text-muted-foreground">
              ({elo})
            </span>
          ) : null}
        </div>
        <CapturedPieces side={color} groups={captured} />
        {advantage > 0 ? (
          <span className="shrink-0 text-xs text-muted-foreground">
            +{advantage}
          </span>
        ) : null}
      </div>
      {clock !== null ? (
        <span
          className={`shrink-0 rounded px-1.5 font-mono text-sm tabular-nums ${
            isToMove ? "bg-foreground text-background" : "text-muted-foreground"
          }`}
        >
          {formatClock(clock)}
        </span>
      ) : null}
    </div>
  )
}
