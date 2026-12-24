"use client"

import { useEffect, useState } from "react"
import { Button } from "@workspace/ui/components/button"
import { Check, Copy } from "lucide-react"

import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { isEmptyBoard } from "@/lib/chess/game-line"
import { buildPgn } from "@/lib/chess/game-pgn"

const COPIED_MS = 2000

type Format = "fen" | "pgn"

/** Copies the shown position (FEN) or the whole game (PGN). */
export function CopyGame() {
  const { t } = useI18n()
  const { state } = useGame()
  const [copied, setCopied] = useState<{ format: Format } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(null), COPIED_MS)
    return () => window.clearTimeout(timer)
  }, [copied])

  if (isEmptyBoard(state)) return null

  async function copy(format: Format) {
    try {
      await navigator.clipboard.writeText(
        format === "fen" ? state.fen : buildPgn(state)
      )
      setFailed(false)
      setCopied({ format })
    } catch {
      setCopied(null)
      setFailed(true)
    }
  }

  return (
    <div className="relative shrink-0 space-y-1">
      <div className="flex gap-2">
        {(["fen", "pgn"] as const).map((format) => {
          const done = copied?.format === format
          const Icon = done ? Check : Copy
          return (
            <Button
              key={format}
              type="button"
              variant="outline"
              size="sm"
              className="h-8 min-w-0 flex-1 gap-1.5 px-2 touch-or-narrow:h-11"
              // A PGN without moves could not be loaded back.
              disabled={format === "pgn" && state.history.length === 0}
              aria-label={t(`copy.${format}`)}
              title={t(`copy.${format}Hint`)}
              onClick={() => void copy(format)}
            >
              <Icon className="size-3.5" />
              {done ? t("copy.done") : t(`copy.${format}`)}
            </Button>
          )
        })}
      </div>
      <span role="status" className="sr-only">
        {copied ? t(`copy.${copied.format}Done`) : ""}
      </span>
      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          {t("copy.failed")}
        </p>
      ) : null}
    </div>
  )
}
