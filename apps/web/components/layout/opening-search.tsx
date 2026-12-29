"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Dialog } from "radix-ui"

import { LoadError } from "@/components/layout/load-error"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { useOpeningIndex } from "@/hooks/use-opening-book"
import { startsFromSetup } from "@/lib/chess/game-line"
import { getOpeningName } from "@/lib/chess/opening-names"
import { searchOpenings } from "@/lib/chess/opening-search"
import type { NamedOpening } from "@/lib/chess/openings"

const MAX_RESULTS = 50

function formatMoves(moves: NamedOpening["moves"]): string {
  return moves
    .map(({ san }, ply) => (ply % 2 === 0 ? `${ply / 2 + 1}. ${san}` : san))
    .join(" ")
}

/** The content of the dialog that puts an opening on the board by its name. */
export function OpeningSearch({ onClose }: { onClose: () => void }) {
  const { t, locale } = useI18n()
  const { state, playLine } = useGame()
  const { index, failed, retry } = useOpeningIndex(true)
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  // Chosen, but it would replace a position set up from FEN.
  const [pending, setPending] = useState<NamedOpening | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const listId = useId()

  const found = useMemo(
    () => (index ? searchOpenings(index, query) : []),
    [index, query]
  )
  const results = found.slice(0, MAX_RESULTS)
  const optionId = (position: number) => `${listId}-${position}`

  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView({ block: "nearest" })
  }, [active, results.length, query])

  // The dialog itself puts the focus in the field when it opens: `autoFocus`
  // would come before its focus trap, and the closing menu would take it back.
  const asked = useRef(false)
  useEffect(() => {
    if (pending) {
      asked.current = true
      cancelRef.current?.focus()
    } else if (asked.current) {
      inputRef.current?.focus()
    }
  }, [pending])

  function show(opening: NamedOpening) {
    playLine(opening.moves.map(({ uci }) => uci))
    onClose()
  }

  function choose(opening: NamedOpening | undefined) {
    if (!opening) return
    if (startsFromSetup(state)) setPending(opening)
    else show(opening)
  }

  const message = !query.trim()
    ? t("openingSearch.hint")
    : !index
      ? t("openingSearch.loading")
      : found.length === 0
        ? t("openingSearch.none")
        : found.length > MAX_RESULTS
          ? t("openingSearch.mostPlayed", {
              count: found.length,
              shown: MAX_RESULTS,
            })
          : t("openingSearch.count", { count: found.length })

  if (pending) {
    return (
      <div className="p-5">
        <Dialog.Title className="text-sm font-semibold">
          {t("openingSearch.replaceTitle")}
        </Dialog.Title>
        <Dialog.Description className="mt-2 text-sm">
          {t("openingSearch.replaceBody")}
        </Dialog.Description>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button
            ref={cancelRef}
            type="button"
            variant="outline"
            className="h-9 px-4 pointer-coarse:h-11"
            onClick={() => setPending(null)}
          >
            {t("openingSearch.back")}
          </Button>
          <Button
            type="button"
            className="h-9 px-4 pointer-coarse:h-11"
            onClick={() => show(pending)}
          >
            {t("openingSearch.replace")}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
      <Dialog.Title className="px-2 pt-1 text-sm font-semibold">
        {t("toolbar.findOpening")}
      </Dialog.Title>
      <Input
        ref={inputRef}
        role="combobox"
        aria-label={t("openingSearch.label")}
        aria-autocomplete="list"
        aria-expanded={results.length > 0}
        aria-controls={results.length > 0 ? listId : undefined}
        aria-activedescendant={
          results.length > 0 ? optionId(active) : undefined
        }
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        placeholder={t("openingSearch.placeholder")}
        className="h-11 shrink-0"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === "Enter") {
            event.preventDefault()
            choose(results[active])
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault()
            if (results.length === 0) return
            const step = event.key === "ArrowDown" ? 1 : -1
            setActive((active + step + results.length) % results.length)
          }
        }}
      />
      {failed ? (
        <LoadError
          message={t("opening.frameFailed")}
          onRetry={() => {
            // The button goes away.
            inputRef.current?.focus()
            retry()
          }}
        />
      ) : (
        <p role="status" className="px-2 text-xs text-muted-foreground">
          {message}
        </p>
      )}
      {results.length > 0 ? (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={t("openingSearch.results")}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {results.map((opening, position) => {
            const name = getOpeningName(opening.name, locale)
            return (
              // The keyboard stays in the field, which names the active option.
              <li
                key={`${opening.eco} ${opening.name}`}
                id={optionId(position)}
                role="option"
                aria-selected={position === active}
                className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-2 py-1.5 aria-selected:bg-muted"
                onPointerMove={() => setActive(position)}
                onClick={() => choose(opening)}
              >
                <span className="min-w-0 flex-1">
                  <span
                    className="block text-sm leading-5"
                    lang={name.translated ? undefined : "en"}
                  >
                    {name.family}
                  </span>
                  {name.variation ? (
                    <span className="block text-xs leading-4" lang="en">
                      {name.variation}
                    </span>
                  ) : null}
                  <span className="line-clamp-2 font-mono text-xs leading-4 text-muted-foreground">
                    {formatMoves(opening.moves)}
                  </span>
                </span>
                <span className="shrink-0 rounded bg-background px-1.5 font-mono text-xs leading-5 ring-1 ring-border">
                  {opening.eco}
                </span>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
