"use client"

import { useId, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"

import { Button } from "@workspace/ui/components/button"

import { FENInput } from "@/components/inputs/fen-input"
import { PGNInput } from "@/components/inputs/pgn-input"
import { useEngine } from "@/hooks/use-engine"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { parsePgn } from "@/lib/chess/fen-pgn"
import { SAMPLE_GAME_PGN } from "@/lib/chess/sample-game"

const controlHeight = "h-9 touch-or-narrow:h-11"

type StartCardProps = {
  fenCorrected: boolean
  onFenCorrected: (fen: string | null) => void
}

export function StartCard({ fenCorrected, onFenCorrected }: StartCardProps) {
  const { t } = useI18n()
  const { loadPgnGame } = useGame()
  const { state: engineState, clearBatchAnalysis } = useEngine()
  const [fenOpen, setFenOpen] = useState(false)
  const fenPanelId = useId()
  const isBatchRunning = engineState.batch.status === "running"

  function handleLoadSample() {
    const parsed = parsePgn(SAMPLE_GAME_PGN)
    if (!parsed.ok) return
    if (!loadPgnGame(parsed.data)) return
    clearBatchAnalysis()
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-background p-4">
      <h2 className="font-heading text-base font-semibold text-foreground">
        {t("start.title")}
      </h2>
      <p className="text-sm text-muted-foreground">{t("start.description")}</p>
      <PGNInput />
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted-foreground">{t("start.or")}</span>
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
      </div>
      <Button
        type="button"
        variant="outline"
        className={`${controlHeight} w-full`}
        disabled={isBatchRunning}
        onClick={handleLoadSample}
      >
        {t("start.loadSample")}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        {t("start.sampleCaption")}
      </p>
      <Button
        type="button"
        variant="ghost"
        className={`${controlHeight} w-full justify-start px-3 text-sm`}
        aria-expanded={fenOpen}
        aria-controls={fenPanelId}
        onClick={() => setFenOpen((open) => !open)}
      >
        {t("start.setFromFen")}
      </Button>
      <AnimatePresence initial={false}>
        {fenOpen ? (
          <motion.div
            id={fenPanelId}
            key="start-fen"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <FENInput corrected={fenCorrected} onCorrected={onFenCorrected} />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  )
}
