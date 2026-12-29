"use client"

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
  type SyntheticEvent,
} from "react"
import { Button } from "@workspace/ui/components/button"

import { LoadError } from "@/components/layout/load-error"
import { getCurrentLine } from "@/context/game-context"
import { useEngine } from "@/hooks/use-engine"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { useOpeningBook } from "@/hooks/use-opening-book"
import { useUI } from "@/hooks/use-ui"
import {
  FRAME_WIDTH,
  LABEL_SIZE,
  layoutFrame,
  type FrameTile,
} from "@/lib/chess/opening-frame"
import { formatPlyLabel, getMoveNumbering } from "@/lib/chess/move-numbering"
import { findOpeningLine } from "@/lib/chess/opening-line"
import { getOpeningName, type OpeningName } from "@/lib/chess/opening-names"

const NO_MOVES: never[] = []

type TileInfo = { move: string; name: OpeningName | null; eco: string }

const isRest = (key: string) => key === "rest"

// Memoized: the engine renders the frame many times for one position.
const Tiles = memo(function Tiles({
  tiles,
  infos,
  restLabel,
  tabStop,
}: {
  tiles: FrameTile[]
  infos: Map<string, TileInfo>
  restLabel: string
  tabStop: string | undefined
}) {
  return tiles.map(({ key, label, rest, points, text }) => {
    const name = infos.get(key)?.name
    return (
      <g
        key={key}
        role="button"
        tabIndex={key === tabStop ? 0 : -1}
        aria-label={
          rest
            ? restLabel
            : [label, name?.family, name?.variation].filter(Boolean).join(", ")
        }
        lang={name && !name.translated ? "en" : undefined}
        data-testid="opening-tile"
        data-move={key}
        className="group pointer-events-auto cursor-pointer outline-none hover:[--frame-tile:color-mix(in_srgb,var(--foreground)_22%,var(--background))]"
      >
        <path
          d={`M${points.map((point) => point.map((n) => n.toFixed(1)).join(" ")).join("L")}Z`}
          strokeWidth={2}
          strokeLinejoin="round"
          className={`group-focus-visible:stroke-foreground group-focus-visible:[stroke-dasharray:none] ${
            rest
              ? "fill-background stroke-muted-foreground group-hover:fill-muted"
              : "fill-(--frame-tile) stroke-(--frame-tile)"
          }`}
          strokeDasharray={rest ? "4 3" : undefined}
        />
        {text ? (
          <text
            transform={`translate(${text.x.toFixed(1)} ${text.y.toFixed(1)}) rotate(${text.rotate})`}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={LABEL_SIZE}
            className="fill-foreground font-mono font-medium select-none"
          >
            {label}
          </text>
        ) : null}
      </g>
    )
  })
})

// Next to the middle of the tile, over the board. The shift grows along the
// side, so the box never goes past an end of the frame.
function previewStyle(
  { x, y, side }: FrameTile["middle"],
  size: { width: number; height: number }
): CSSProperties {
  const inner = FRAME_WIDTH + 6
  if (side % 2 === 0) {
    return {
      left: x,
      [side === 0 ? "top" : "bottom"]: inner,
      transform: `translateX(${(-100 * x) / size.width}%)`,
    }
  }
  return {
    top: y,
    [side === 1 ? "right" : "left"]: inner,
    transform: `translateY(${(-100 * y) / size.height}%)`,
  }
}

/** The move and its opening. Tiles have the same in their labels. */
function Preview({
  tile,
  info,
  restLabel,
  size,
}: {
  tile: FrameTile
  info: TileInfo | undefined
  restLabel: string
  size: { width: number; height: number }
}) {
  return (
    <div
      aria-hidden="true"
      data-testid="opening-preview"
      style={previewStyle(tile.middle, size)}
      className="absolute z-30 w-max max-w-60 rounded-lg bg-popover px-3 py-2 text-sm leading-5 text-popover-foreground shadow-md ring-1 ring-foreground/10"
    >
      {info ? (
        <>
          <p className="flex items-center gap-2 font-mono font-semibold">
            {info.move}
            {info.eco ? (
              <span className="rounded bg-muted px-1.5 text-xs leading-5 font-normal text-foreground">
                {info.eco}
              </span>
            ) : null}
          </p>
          {info.name ? (
            <>
              <p>{info.name.family}</p>
              <p className="text-xs leading-4 text-muted-foreground">
                {info.name.variation}
              </p>
            </>
          ) : null}
        </>
      ) : (
        restLabel
      )}
    </div>
  )
}

const tileKey = (event: SyntheticEvent) =>
  (event.target as Element).closest("[data-move]")?.getAttribute("data-move")

/**
 * The known moves from the shown position, on a strip around the board. It is
 * outside the board panel, so the downloaded picture leaves it out. For the
 * keyboard it is a toolbar: one stop for Tab, with arrows between the tiles.
 */
export function OpeningFrame({
  areaRef,
}: {
  areaRef: RefObject<HTMLDivElement | null>
}) {
  const { t, locale } = useI18n()
  const { state, makeMove, goToMove, goToVariationMove } = useGame()
  const { state: engineState } = useEngine()
  const { state: uiState } = useUI()
  const { book, failed, retry } = useOpeningBook(true)
  const [size, setSize] = useState({ width: 0, height: 0 })
  // The position whose moves over the limit are shown.
  const [restOf, setRestOf] = useState<string | null>(null)
  const showRest = restOf === state.fen
  // Tiles belong to one view: after a move the same key can be another tile.
  const view = `${state.fen} ${showRest}`
  const [hovered, setHovered] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)
  const [tabStop, setTabStop] = useState<string | null>(null)
  const focusTile = useRef(false)

  const measure = useCallback((node: SVGSVGElement | null) => {
    if (!node) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect
      setSize({ width, height })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const covered = uiState.guessMode && !engineState.guessRevealed
  const position = useMemo(
    () => (book ? book.find(state.fen) : null),
    [book, state.fen]
  )
  const moves = covered ? NO_MOVES : (position?.moves ?? NO_MOVES)
  const tiles = useMemo(
    () => layoutFrame(moves, size.width, size.height, showRest),
    [moves, size, showRest]
  )
  const line = useMemo(
    () =>
      book
        ? findOpeningLine(book, [
            state.initialFen,
            ...getCurrentLine(state).map(({ fen }) => fen),
          ])
        : null,
    [book, state]
  )
  const lastKnown = position ? null : (line?.lastKnown ?? null)

  // As above the move list, a move to a position without a name keeps the
  // last one.
  const lastOpening = line?.opening ?? null
  const infos = useMemo(() => {
    const number = formatPlyLabel(1, getMoveNumbering(state.fen))
    return new Map(
      moves.map(({ uci, san, opening }) => {
        const shown = opening ?? lastOpening
        const info: TileInfo = {
          move: `${number} ${san}`,
          name: shown ? getOpeningName(shown.name, locale) : null,
          eco: shown?.eco ?? "",
        }
        return [uci, info]
      })
    )
  }, [moves, lastOpening, locale, state.fen])

  const inView = (id: string | null) =>
    tiles.find(({ key }) => id === `${view} ${key}`)
  const previewTile = inView(hovered) ?? inView(focused)
  const tabTile = inView(tabStop) ?? tiles[0]
  const restCount = tiles.at(-1)?.rest ? moves.length - (tiles.length - 1) : 0
  const restLabel = t("opening.rest", { count: restCount })

  // The played tile is gone, so the focus goes to the first new one.
  useLayoutEffect(() => {
    if (!focusTile.current) return
    focusTile.current = false
    const area = areaRef.current
    const next = area?.querySelector<SVGElement>('[data-move][tabindex="0"]')
    ;(next ?? area)?.focus({ preventScroll: true })
  }, [areaRef, tiles])

  const previewing = previewTile !== undefined
  useEffect(() => {
    if (!previewing) return
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return
      setHovered(null)
      setFocused(null)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [previewing])

  function play(key: string, moveFocus: boolean) {
    if (isRest(key)) {
      setRestOf(showRest ? null : state.fen)
      focusTile.current = moveFocus
      return
    }
    const played = makeMove(
      key.slice(0, 2),
      key.slice(2, 4),
      key[4],
      state.fen,
      true
    )
    focusTile.current = played && moveFocus
  }

  function handleClick(event: MouseEvent) {
    const key = tileKey(event)
    // The second half of a double click would play the reply that is now there.
    if (!key || event.detail > 1) return
    // A screen reader clicks without a pointer.
    play(key, event.detail === 0)
  }

  function handleKeyDown(event: KeyboardEvent) {
    const key = tileKey(event)
    if (!key || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      if (!event.repeat) play(key, true)
      return
    }
    const index = tiles.findIndex((tile) => tile.key === key)
    const target = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: -1,
    }[event.key]
    if (target === undefined) return
    // Prevented, so the page does not step through the game too.
    event.preventDefault()
    const next = tiles.at(target % tiles.length)!.key
    event.currentTarget
      .querySelector<SVGElement>(`[data-move="${next}"]`)
      ?.focus({ preventScroll: true })
  }

  // The button goes away on a click, so keep the focus in this place.
  const keepFocus = () => areaRef.current?.focus({ preventScroll: true })

  function backToKnown(index: number) {
    const branch = state.variation?.branchIndex ?? 0
    keepFocus()
    if (state.variationIndex !== null && index > branch) {
      goToVariationMove(index - branch)
    } else {
      goToMove(index)
    }
  }

  const message = covered
    ? t("opening.covered")
    : !book
      ? null
      : !position
        ? t("opening.outside")
        : moves.length === 0
          ? t("opening.lineEnd")
          : null

  return (
    <div
      ref={areaRef}
      role={tiles.length > 0 ? "toolbar" : "group"}
      aria-label={t("opening.continuations")}
      tabIndex={-1}
      data-testid="opening-frame"
      className="pointer-events-none absolute inset-0 hidden rounded-md outline-none [--frame-tile:color-mix(in_srgb,var(--foreground)_10%,var(--background))] focus-visible:ring-3 focus-visible:ring-ring lg:block"
    >
      <svg
        ref={measure}
        className="absolute inset-0 size-full"
        role={tiles.length > 0 ? "none" : undefined}
        aria-hidden={tiles.length > 0 ? undefined : true}
        onMouseDown={(event) => {
          // No focus from a click, as on the board: the arrows then step
          // through the game.
          event.preventDefault()
          const active = document.activeElement
          if (active instanceof HTMLElement || active instanceof SVGElement) {
            active.blur()
          }
        }}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onMouseOver={(event) => setHovered(`${view} ${tileKey(event)}`)}
        onMouseLeave={() => setHovered(null)}
        onFocus={(event) => {
          setFocused(`${view} ${tileKey(event)}`)
          setTabStop(`${view} ${tileKey(event)}`)
        }}
        onBlur={() => setFocused(null)}
      >
        {tiles.length > 0 ? (
          <Tiles
            tiles={tiles}
            infos={infos}
            restLabel={restLabel}
            tabStop={tabTile?.key}
          />
        ) : size.width > FRAME_WIDTH ? (
          <rect
            x={FRAME_WIDTH / 2}
            y={FRAME_WIDTH / 2}
            width={size.width - FRAME_WIDTH}
            height={size.height - FRAME_WIDTH}
            fill="none"
            strokeWidth={FRAME_WIDTH - 2}
            className="stroke-muted"
          />
        ) : null}
      </svg>
      {previewTile ? (
        <Preview
          tile={previewTile}
          info={infos.get(previewTile.key)}
          restLabel={restLabel}
          size={size}
        />
      ) : null}
      {message || failed ? (
        <div className="absolute inset-x-0 top-0 z-10 flex h-[34px] items-center justify-center gap-2 text-sm">
          {failed && !covered ? (
            <div className="pointer-events-auto rounded-lg bg-background py-1 shadow-md ring-1 ring-foreground/10">
              <LoadError
                message={t("opening.frameFailed")}
                onRetry={() => {
                  keepFocus()
                  retry()
                }}
              />
            </div>
          ) : (
            <>
              <span className="text-foreground">{message}</span>
              {lastKnown !== null && !covered ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="pointer-events-auto h-[26px] px-2.5 dark:bg-background pointer-coarse:h-11"
                  onClick={() => backToKnown(lastKnown)}
                >
                  {t("opening.backToKnown")}
                </Button>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
