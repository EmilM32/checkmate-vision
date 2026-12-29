"use client"

import { memo, type CSSProperties } from "react"

import type { EngineRank } from "@/hooks/use-known-moves"
import {
  FRAME_WIDTH,
  LABEL_SIZE,
  type FrameTile,
} from "@/lib/chess/opening-frame"
import { PV_LINE_COLORS } from "@/lib/chess/pv-line-colors"

const BADGE_RADIUS = 7
const BADGE_TEXT = "#0b1120"
// Between the number and the label.
const BADGE_GAP = 4

type Offset = { x: number; y: number }

/**
 * Where the number goes, and how far the label makes room for it. It is beside
 * the label, in the direction of the strip. On a tile too short for both, a
 * label along the strip has it over the outer edge, and one across the strip
 * moves a little.
 */
function placeBadge(
  { side, length }: FrameTile["middle"],
  rotated: boolean,
  labelWidth: number
): { badge: Offset; label: number } {
  const upright = side % 2 === 1
  const alongStrip = upright === rotated
  const half = (alongStrip ? labelWidth : LABEL_SIZE) / 2
  const beside = half + BADGE_GAP + BADGE_RADIUS
  const at = (along: number): Offset =>
    upright ? { x: 0, y: along } : { x: along, y: 0 }

  if (length >= 2 * (beside + BADGE_RADIUS + 1)) {
    return { badge: at(-beside), label: 0 }
  }
  if (!alongStrip) return { badge: at(-9), label: 5 }
  const out = (side === 0 || side === 3 ? -1 : 1) * (FRAME_WIDTH / 2 - 3)
  return { badge: upright ? { x: out, y: 0 } : { x: 0, y: out }, label: 0 }
}

/**
 * One move on the frame. Memoized with plain props: a new score of the engine
 * draws only the tiles that it changes.
 */
export const OpeningTile = memo(function OpeningTile({
  tile: { key, label, rest, points, text, middle },
  move,
  ariaLabel,
  lang,
  engine,
  played,
  tabStop,
}: {
  tile: FrameTile
  /** The move on the tile for the engine, which is empty without one. */
  move?: string
  ariaLabel: string
  lang?: string
  engine: EngineRank | null
  played: boolean
  tabStop: boolean
}) {
  const outside = key === "engine"
  const empty = outside && !move
  const shownLabel = move ?? label
  const upright = middle.side % 2 === 1
  const labelWidth = shownLabel.length * LABEL_SIZE * 0.6
  const { badge, label: shift } = placeBadge(
    middle,
    text?.rotate !== 0,
    labelWidth
  )
  const room = engine ? shift : 0

  return (
    <>
      <g
        role="button"
        tabIndex={tabStop ? 0 : -1}
        aria-label={ariaLabel}
        aria-disabled={empty || undefined}
        lang={lang}
        data-testid="opening-tile"
        data-move={key}
        data-engine={engine ?? undefined}
        data-played={played || undefined}
        style={
          engine
            ? ({ "--line": PV_LINE_COLORS[engine] } as CSSProperties)
            : undefined
        }
        className={`group outline-none ${
          empty ? "" : "pointer-events-auto cursor-pointer"
        } ${
          engine
            ? "[--frame-edge:var(--line)] [--frame-tile:color-mix(in_srgb,var(--line)_30%,var(--background))] hover:[--frame-tile:color-mix(in_srgb,var(--line)_50%,var(--background))]"
            : "[--frame-edge:var(--frame-tile)] hover:[--frame-tile:color-mix(in_srgb,var(--foreground)_22%,var(--background))]"
        }`}
      >
        <path
          d={`M${points.map((point) => point.map((n) => n.toFixed(1)).join(" ")).join("L")}Z`}
          strokeWidth={2}
          strokeLinejoin="round"
          className={`group-focus-visible:stroke-foreground group-focus-visible:[stroke-dasharray:none] ${
            empty
              ? "fill-muted/50 stroke-none"
              : rest || outside
                ? `fill-background group-hover:fill-muted ${
                    engine ? "stroke-(--frame-edge)" : "stroke-muted-foreground"
                  }`
                : "fill-(--frame-tile) stroke-(--frame-edge)"
          }`}
          strokeDasharray={rest || outside ? "4 3" : undefined}
        />
        {text && shownLabel ? (
          <g
            transform={`translate(${(text.x + (upright ? 0 : room)).toFixed(1)} ${(text.y + (upright ? room : 0)).toFixed(1)}) rotate(${text.rotate})`}
          >
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={LABEL_SIZE}
              className="fill-foreground font-mono font-medium select-none"
            >
              {shownLabel}
            </text>
            {played ? (
              <line
                x1={-labelWidth / 2}
                x2={labelWidth / 2}
                y1={8.5}
                y2={8.5}
                strokeWidth={2}
                className="stroke-foreground"
              />
            ) : null}
          </g>
        ) : null}
      </g>
      {/* Outside the button, whose visible name is then only the move. */}
      {engine ? (
        <g
          aria-hidden="true"
          transform={`translate(${(middle.x + badge.x).toFixed(1)} ${(middle.y + badge.y).toFixed(1)})`}
        >
          <circle r={BADGE_RADIUS} fill={PV_LINE_COLORS[engine]} />
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={10}
            fill={BADGE_TEXT}
            className="font-mono font-bold select-none"
          >
            {engine}
          </text>
        </g>
      ) : null}
    </>
  )
})
