"use client"

import {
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

import { OpeningTile } from "@/components/board/opening-tile"
import { LoadError } from "@/components/layout/load-error"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import {
  useKnownMoves,
  type KnownMove,
  type MoveMark,
} from "@/hooks/use-known-moves"
import {
  FRAME_WIDTH,
  layoutFrame,
  type FrameTile,
} from "@/lib/chess/opening-frame"
import { PV_LINE_COLORS } from "@/lib/chess/pv-line-colors"

const NO_MARK: MoveMark = { engine: null, played: false }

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
  title,
  info,
  text,
  games,
  mark,
  notes,
  size,
}: {
  tile: FrameTile
  title: string
  info: KnownMove | undefined
  text: string
  games: string[]
  mark: MoveMark
  notes: string[]
  size: { width: number; height: number }
}) {
  return (
    <div
      aria-hidden="true"
      data-testid="opening-preview"
      style={previewStyle(tile.middle, size)}
      className="absolute z-30 w-max max-w-60 rounded-lg bg-popover px-3 py-2 text-sm leading-5 text-popover-foreground shadow-md ring-1 ring-foreground/10"
    >
      {title ? (
        <p className="flex items-center gap-2 font-mono font-semibold">
          {title}
          {info?.eco ? (
            <span className="rounded bg-muted px-1.5 text-xs leading-5 font-normal text-foreground">
              {info.eco}
            </span>
          ) : null}
        </p>
      ) : null}
      {text ? <p>{text}</p> : null}
      {info?.name ? (
        <>
          <p>{info.name.family}</p>
          <p className="text-xs leading-4 text-muted-foreground">
            {info.name.variation}
          </p>
        </>
      ) : null}
      {games.map((line) => (
        <p key={line} className="mt-1 text-xs leading-4">
          {line}
        </p>
      ))}
      {notes.map((note, index) => (
        <p
          key={note}
          className="mt-1 flex items-center gap-1.5 text-xs leading-4"
        >
          {mark.engine && index === 0 ? (
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: PV_LINE_COLORS[mark.engine] }}
            />
          ) : null}
          {note}
        </p>
      ))}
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
  const { t } = useI18n()
  const { state } = useGame()
  const {
    moves,
    marks,
    outside,
    hasEngine,
    describeMark,
    describeGames,
    message,
    failed,
    retry,
    goBack,
    play: playMove,
  } = useKnownMoves()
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

  const tiles = useMemo(
    () => layoutFrame(moves, size.width, size.height, showRest, hasEngine),
    [moves, size, showRest, hasEngine]
  )
  const infos = useMemo(
    () => new Map(moves.map((move) => [move.uci, move])),
    [moves]
  )

  // The place for a move of the engine can be empty.
  const active = tiles.filter(({ key }) => key !== "engine" || outside)
  const inView = (id: string | null) =>
    active.find(({ key }) => id === `${view} ${key}`)
  const previewTile = inView(hovered) ?? inView(focused)
  const tabTile = inView(tabStop) ?? active[0]

  // The tile for the other moves has the best of their marks.
  const shown = new Set(tiles.map(({ key }) => key))
  const hidden = moves.filter(({ uci }) => !shown.has(uci))
  const hiddenMarks = hidden.flatMap(({ uci }) => marks.get(uci) ?? [])
  const restMark: MoveMark = {
    engine:
      ([1, 2, 3] as const).find((rank) =>
        hiddenMarks.some(({ engine }) => engine === rank)
      ) ?? null,
    played: hiddenMarks.some(({ played }) => played),
  }

  function describe(key: string) {
    if (key === "rest") {
      const text = t("opening.rest", { count: hidden.length })
      return { mark: restMark, title: "", text, label: text, games: [] }
    }
    if (key === "engine") {
      return {
        mark: outside?.mark ?? NO_MARK,
        title: outside?.san ?? "",
        text: t("opening.outside"),
        label: outside
          ? `${outside.san}, ${t("opening.outside")}`
          : t("opening.engineEmpty"),
        games: [],
      }
    }
    const info = infos.get(key)
    return {
      mark: marks.get(key) ?? NO_MARK,
      title: info?.label ?? "",
      text: "",
      label: [info?.san, info?.name?.family, info?.name?.variation]
        .filter(Boolean)
        .join(", "),
      games: info ? describeGames(info) : [],
    }
  }

  const preview = previewTile ? describe(previewTile.key) : null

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
    if (key === "engine" && !outside) return
    if (key === "rest") {
      setRestOf(showRest ? null : state.fen)
      focusTile.current = moveFocus
      return
    }
    const played = playMove(key === "engine" ? outside!.uci : key)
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
    const index = active.findIndex((tile) => tile.key === key)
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
    const next = active.at(target % active.length)!.key
    event.currentTarget
      .querySelector<SVGElement>(`[data-move="${next}"]`)
      ?.focus({ preventScroll: true })
  }

  // The button goes away on a click, so keep the focus in this place.
  const keepFocus = () => areaRef.current?.focus({ preventScroll: true })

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
        className="absolute inset-0 size-full overflow-visible"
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
          tiles.map((tile) => {
            const { mark, label, games } = describe(tile.key)
            const notes = describeMark(mark)
            return (
              <OpeningTile
                key={tile.key}
                tile={tile}
                move={tile.key === "engine" ? outside?.san : undefined}
                ariaLabel={[label, ...notes, ...games].join(", ")}
                engine={mark.engine}
                played={mark.played}
                tabStop={tile === tabTile}
              />
            )
          })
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
      {previewTile && preview ? (
        <Preview
          tile={previewTile}
          info={infos.get(previewTile.key)}
          size={size}
          {...preview}
          notes={describeMark(preview.mark)}
        />
      ) : null}
      {message || failed ? (
        <div className="absolute inset-x-0 top-0 z-10 flex h-[34px] items-center justify-center gap-2 text-sm">
          {failed ? (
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
              {goBack ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="pointer-events-auto h-[26px] px-2.5 dark:bg-background pointer-coarse:h-11"
                  onClick={() => {
                    keepFocus()
                    goBack()
                  }}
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
