"use client"

import { useLayoutEffect, useRef } from "react"
import { Button } from "@workspace/ui/components/button"

import { VariationUndo } from "@/components/board/variation-undo"
import { LoadError } from "@/components/layout/load-error"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { useKnownMoves } from "@/hooks/use-known-moves"
import { PV_LINE_COLORS } from "@/lib/chess/pv-line-colors"

/** The known moves on a phone, where a frame would make the board too small. */
export function OpeningList() {
  const { t } = useI18n()
  const { canRestoreVariation } = useGame()
  const { moves, marks, describeMark, message, failed, retry, goBack, play } =
    useKnownMoves()
  const areaRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const focusFirst = useRef(false)

  // The controls below go away when they are used, so the focus stays here.
  const keepFocus = () => areaRef.current?.focus({ preventScroll: true })

  // The played move is gone: the new ones start at the top of the list.
  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0
    if (!focusFirst.current) return
    focusFirst.current = false
    listRef.current?.querySelector("button")?.focus({ preventScroll: true })
  }, [moves])

  const mostLines = moves[0]?.lines ?? 1

  return (
    <div
      ref={areaRef}
      role="group"
      aria-label={t("opening.continuations")}
      tabIndex={-1}
      data-testid="opening-list"
      className="flex h-full min-h-0 flex-col rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring"
    >
      {/* One height with and without "Undo", so the list does not move. */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 px-2">
        <h2
          className={
            canRestoreVariation ? "sr-only" : "text-sm text-muted-foreground"
          }
        >
          {t("opening.continuations")}
        </h2>
        <div className="ml-auto">
          <VariationUndo returnFocusRef={areaRef} />
        </div>
      </div>
      {failed ? (
        <div className="flex flex-1 items-center justify-center">
          <LoadError
            message={t("opening.frameFailed")}
            onRetry={() => {
              keepFocus()
              retry()
            }}
          />
        </div>
      ) : message ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-sm">
          <p>{message}</p>
          {goBack ? (
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() => {
                keepFocus()
                goBack()
              }}
            >
              {t("opening.backToKnown")}
            </Button>
          ) : null}
        </div>
      ) : (
        <ul
          ref={listRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {moves.map(({ uci, label, name, eco, lines }) => {
            const mark = marks.get(uci)
            return (
              <li key={uci}>
                <button
                  type="button"
                  data-move={uci}
                  className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-1.5 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
                  onClick={(event) => {
                    // The second half of a double tap would play the reply that
                    // is now there.
                    if (event.detail > 1) return
                    keepFocus()
                    // No pointer: the keyboard goes on from the first new move.
                    focusFirst.current = play(uci) && event.detail === 0
                  }}
                >
                  <span
                    className={`w-24 shrink-0 font-mono text-sm font-semibold ${
                      mark?.played ? "underline underline-offset-4" : ""
                    }`}
                  >
                    {label}
                  </span>
                  <span className="min-w-0 flex-1">
                    {name ? (
                      <>
                        <span
                          className="line-clamp-2 text-sm leading-5"
                          lang={name.translated ? undefined : "en"}
                        >
                          {name.family}
                        </span>
                        <span
                          className="line-clamp-2 text-xs leading-4 text-muted-foreground"
                          lang="en"
                        >
                          {name.variation}
                        </span>
                      </>
                    ) : null}
                    {/* As long as the tile on the frame: the square root of the
                      number of named lines. */}
                    <span
                      aria-hidden="true"
                      data-testid="opening-lines"
                      className="mt-1 block h-1 rounded-full bg-muted-foreground/60"
                      style={{
                        width: `${100 * Math.sqrt(lines / mostLines)}%`,
                      }}
                    />
                  </span>
                  {mark ? (
                    <span className="sr-only">
                      {describeMark(mark).join(", ")}
                    </span>
                  ) : null}
                  {mark?.engine ? (
                    <span
                      aria-hidden="true"
                      data-testid="opening-engine-rank"
                      className="flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold text-slate-950"
                      style={{ backgroundColor: PV_LINE_COLORS[mark.engine] }}
                    >
                      {mark.engine}
                    </span>
                  ) : null}
                  {eco ? (
                    <span className="shrink-0 rounded bg-muted px-1.5 font-mono text-xs leading-5">
                      {eco}
                    </span>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
