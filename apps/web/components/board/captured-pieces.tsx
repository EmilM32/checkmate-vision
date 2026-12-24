"use client"

import { defaultPieces } from "react-chessboard"

import { useI18n } from "@/hooks/use-i18n"
import { getPluralForm } from "@/i18n/plural"
import type { CapturedGroup } from "@/lib/chess/player-info"

type CapturedPiecesProps = {
  // The side that made the captures; the pieces have the other color.
  side: "white" | "black"
  groups: CapturedGroup[]
}

/** One icon per kind of captured piece, with a count from two pieces up. */
export function CapturedPieces({ side, groups }: CapturedPiecesProps) {
  const { locale, t } = useI18n()
  if (groups.length === 0) return null

  const label = t(`captured.${side}`, {
    count: groups.reduce((sum, { count }) => sum + count, 0),
    pieces: groups
      .map(({ piece, count }) => {
        const name = t(
          `captured.pieces.${piece}.${getPluralForm(locale, count)}`
        )
        return count > 1 ? `${count} ${name}` : name
      })
      .join(", "),
  })
  const color = side === "white" ? "b" : "w"

  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-testid={`captured-by-${side}`}
      className="flex shrink-0 items-center gap-1"
    >
      {groups.map(({ piece, count }) => (
        <span key={piece} className="flex items-center">
          <span
            className={`-mx-0.5 size-5 ${
              // Black pieces have a black outline, lost on the dark theme.
              color === "b"
                ? "dark:[filter:drop-shadow(0.5px_0_0_#d4d4d8)_drop-shadow(-0.5px_0_0_#d4d4d8)_drop-shadow(0_0.5px_0_#d4d4d8)_drop-shadow(0_-0.5px_0_#d4d4d8)]"
                : ""
            }`}
          >
            {defaultPieces[`${color}${piece.toUpperCase()}`]?.()}
          </span>
          {count > 1 ? (
            <span className="text-xs text-foreground tabular-nums">
              ×{count}
            </span>
          ) : null}
        </span>
      ))}
    </span>
  )
}
