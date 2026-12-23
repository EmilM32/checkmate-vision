"use client"

import { useMemo } from "react"

import { squareCenterUnits } from "@/lib/chess/board-coordinates"
import { getMoveTargets } from "@/lib/chess/click-move"

type MoveHintsProps = {
  fen: string
  square: string
  boardFlipped: boolean
}

// Above the arrows (20), so an arrow does not cover a square to go to.
// Dark with a light edge: one of the two stands out on every square, in both
// themes and over the heatmap and the arrows.
const DARK = "#10231a"
const LIGHT = "#f8fafc"

/** The picked-up piece and the squares it can go to: a dot, or a ring to take. */
export function MoveHints({ fen, square, boardFlipped }: MoveHintsProps) {
  const targets = useMemo(() => getMoveTargets(fen, square), [fen, square])
  const origin = squareCenterUnits(square, boardFlipped)
  if (!origin) return null

  return (
    <svg
      className="pointer-events-none absolute inset-0 z-21 size-full"
      viewBox="0 0 8 8"
      aria-hidden="true"
      data-testid="move-hints"
      data-export-ignore
      data-selected={square}
    >
      <g fill="none">
        <rect
          x={origin.x - 0.46}
          y={origin.y - 0.46}
          width={0.92}
          height={0.92}
          stroke={LIGHT}
          strokeWidth={0.08}
        />
        <rect
          x={origin.x - 0.46}
          y={origin.y - 0.46}
          width={0.92}
          height={0.92}
          stroke={DARK}
          strokeWidth={0.04}
        />
      </g>
      {targets.map((target) => {
        const center = squareCenterUnits(target.square, boardFlipped)
        if (!center) return null

        return target.capture ? (
          <g key={target.square} data-capture={target.square} fill="none">
            <circle
              cx={center.x}
              cy={center.y}
              r={0.43}
              stroke={LIGHT}
              strokeWidth={0.12}
            />
            <circle
              cx={center.x}
              cy={center.y}
              r={0.43}
              stroke={DARK}
              strokeWidth={0.07}
            />
          </g>
        ) : (
          <circle
            key={target.square}
            data-target={target.square}
            cx={center.x}
            cy={center.y}
            r={0.14}
            fill={DARK}
            stroke={LIGHT}
            strokeWidth={0.035}
          />
        )
      })}
    </svg>
  )
}
