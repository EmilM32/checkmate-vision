"use client"

import { useId, useState, type Ref } from "react"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"

import { useTraining } from "@/context/training-context"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { parseTypedMove } from "@/lib/chess/move-input"

type MoveError = { fen: string; key: string; move: string }

// Plays a typed move the same way as a dropped piece, so the whole game works
// without a mouse.
export function MoveInput({
  className,
  inputRef,
}: {
  className?: string
  inputRef?: Ref<HTMLInputElement>
}) {
  const { t } = useI18n()
  const { state, makeMove } = useGame()
  const { training, play } = useTraining()
  const [value, setValue] = useState("")
  const [error, setError] = useState<MoveError | null>(null)
  const fieldId = useId()
  const errorId = useId()

  // An error belongs to the position it was made in.
  const shownError = error?.fen === state.fen ? error : null

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const text = value.trim()
    if (!text) return

    const move = parseTypedMove(state.fen, text)
    if (move.ok && training) {
      // The training itself says what is wrong with a legal move.
      play(move.from, move.to, move.promotion, state.fen)
      setValue("")
      return
    }
    if (move.ok && makeMove(move.from, move.to, move.promotion, state.fen)) {
      setValue("")
      setError(null)
      return
    }

    const key =
      !move.ok && move.reason === "promotion"
        ? "moveInput.promotion"
        : "moveInput.illegal"
    setError({ fen: state.fen, key, move: text })
  }

  return (
    <form onSubmit={handleSubmit} className={cn("relative", className)}>
      <div className="relative">
        <label
          htmlFor={fieldId}
          className="pointer-events-none absolute top-1.5 left-4 text-xs leading-none text-muted-foreground"
        >
          {t("moveInput.label")}
        </label>
        <Input
          ref={inputRef}
          id={fieldId}
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            setError(null)
          }}
          placeholder={t("moveInput.placeholder")}
          className="h-12 px-4 pt-5 pb-1 lg:h-11"
          maxLength={12}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          aria-invalid={shownError ? true : undefined}
          aria-describedby={shownError ? errorId : undefined}
        />
      </div>
      {/* Always mounted, so a screen reader hears the text appear. From lg the
          rows under the board have a fixed height, so it floats over the
          player name above, where it covers no button. */}
      <p
        id={errorId}
        aria-live="polite"
        className={cn(
          "text-xs text-destructive lg:absolute lg:bottom-full lg:left-0 lg:z-10 lg:w-max",
          shownError &&
            "px-4 pt-1 lg:mb-3 lg:rounded-xl lg:bg-background lg:px-2 lg:py-1 lg:ring-1 lg:ring-border"
        )}
      >
        {shownError ? t(shownError.key, { move: shownError.move }) : null}
      </p>
    </form>
  )
}
