"use client"

import { useId, useState } from "react"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { correctFen, validateFen } from "@/lib/chess/fen-pgn"

type FENInputProps = {
  /** The position on the board came from a FEN that had to be corrected. */
  corrected: boolean
  /** Gets the FEN on the board when it was corrected, `null` when it was not. */
  onCorrected: (fen: string | null) => void
}

export function FENInput({ corrected, onCorrected }: FENInputProps) {
  const { t } = useI18n()
  const { state, setPositionFromFen } = useGame()
  const [value, setValue] = useState(state.fen)
  // The key, not the sentence: a language switch re-renders this text.
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [errorAttempt, setErrorAttempt] = useState(0)
  const fieldId = useId()
  const errorId = useId()
  const noteId = useId()

  // Follow the board, but keep what the user typed until the position changes.
  const [syncedFen, setSyncedFen] = useState(state.fen)
  if (syncedFen !== state.fen) {
    setSyncedFen(state.fen)
    setValue(state.fen)
  }

  function reportError(key: string) {
    setErrorKey(key)
    setErrorAttempt((attempt) => attempt + 1)
  }

  function handleApplyFen() {
    onCorrected(null)
    const correction = correctFen(value)
    const validation = validateFen(correction.fen)
    if (!validation.ok) {
      reportError(validation.error)
      return
    }

    const ok = setPositionFromFen(correction.fen)
    if (!ok) {
      reportError("errors.fenSetFailed")
      return
    }

    setErrorKey(null)
    if (correction.corrected) {
      setValue(correction.fen)
      onCorrected(correction.fen)
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={fieldId} className="text-xs text-muted-foreground">
        {t("common.fen")}
        <span className="sr-only">{t("inputs.fenLabelHint")}</span>
      </label>
      <Input
        id={fieldId}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="font-mono touch-or-narrow:h-11"
        aria-invalid={errorKey ? true : undefined}
        aria-describedby={errorKey ? errorId : corrected ? noteId : undefined}
      />
      {errorKey ? (
        <p
          key={errorAttempt}
          id={errorId}
          role="alert"
          className="text-sm text-destructive"
        >
          {t(errorKey)}
        </p>
      ) : null}
      <p
        id={noteId}
        role="status"
        className={corrected ? "text-sm text-muted-foreground" : "sr-only"}
      >
        {corrected ? t("inputs.fenCorrected") : ""}
      </p>
      <div>
        <Button size="sm" className="h-11" onClick={handleApplyFen}>
          {t("inputs.setFen")}
        </Button>
      </div>
    </div>
  )
}
