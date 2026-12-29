"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { Chess } from "chess.js"

import { useEngineContext } from "@/context/engine-context"
import { useGameContext, type GameState } from "@/context/game-context"
import { useUIContext } from "@/context/ui-context"
import { useOpeningBook } from "@/hooks/use-opening-book"
import {
  checkMove,
  getAnswer,
  pickReply,
  type TrainingLine,
} from "@/lib/chess/training"
import { splitUci, toSan } from "@/lib/chess/uci"
import type { OpeningMove } from "@/lib/chess/openings"
import { MoveJudge } from "@/lib/engine/move-judge"

/** Long enough to see the own move land before the reply. */
export const REPLY_DELAY_MS = 500

const NO_MOVES: OpeningMove[] = []

export type TrainingFeedback = {
  /** The position it belongs to. */
  fen: string
  /** The player asked for the move, or tried one that is not right. */
  kind: "hint" | "other" | "outside"
  /** The tried move, in SAN. */
  tried: string
  answer: { uci: string; san: string }
  /** What the engine says about a move outside the known lines. */
  engine: "checking" | "good" | null
}

export type Training = TrainingLine & {
  color: "w" | "b"
  /** Goes on after the line, with any known moves. */
  free: boolean
  /** Moves that the player did not know at first, by ply. */
  missed: number[]
  feedback: TrainingFeedback | null
  /** What was there before: it comes back at the end. */
  saved: { game: GameState; boardFlipped: boolean; guessMode: boolean }
}

/**
 * "away": an earlier position is on the board. "done": the end of the line.
 * "end": no known moves are left.
 */
export type TrainingStatus =
  "loading" | "yours" | "reply" | "away" | "done" | "end"

type TrainingContextValue = {
  training: Training | null
  status: TrainingStatus
  /** At the end of the line, known moves lead further. */
  canContinue: boolean
  start: (line: TrainingLine, color: "w" | "b") => void
  /** The same line again, with either color. */
  restart: (color?: "w" | "b") => void
  goOn: () => void
  showAnswer: () => void
  /** Takes the place of `makeMove` while a training is on. */
  play: (
    from: string,
    to: string,
    promotion?: string,
    shownFen?: string
  ) => boolean
  /** Ends it and brings back the game, in practice or in analysis. */
  stop: (guessMode?: boolean) => void
  /** Ends it for a new analysis, which replaces the game too. */
  discard: () => void
}

const noop = () => {}

const NO_TRAINING: TrainingContextValue = {
  training: null,
  status: "loading",
  canContinue: false,
  start: noop,
  restart: noop,
  goOn: noop,
  showAnswer: noop,
  play: () => false,
  stop: noop,
  discard: noop,
}

const TrainingContext = createContext(NO_TRAINING)

export function TrainingProvider({ children }: { children: ReactNode }) {
  const { state: game, makeMove, newGame, restoreState } = useGameContext()
  const { state: engine, dispatch: engineDispatch } = useEngineContext()
  const { state: ui, dispatch: uiDispatch } = useUIContext()
  const [training, setTraining] = useState<Training | null>(null)
  const { book } = useOpeningBook(training !== null)
  const judgeRef = useRef<MoveJudge | null>(null)

  const ply = game.history.length
  const known = book?.find(game.fen)?.moves ?? NO_MOVES
  const inLine = training !== null && ply < training.moves.length
  const status: TrainingStatus =
    !training || !book
      ? "loading"
      : // The moves of the training are its main line, so this is its end.
        game.currentMoveIndex < ply
        ? "away"
        : !inLine && !training.free
          ? "done"
          : !inLine && known.length === 0
            ? "end"
            : game.turn === training.color
              ? "yours"
              : "reply"

  const active = training !== null
  useEffect(() => {
    if (!active) return
    return () => {
      judgeRef.current?.close()
      judgeRef.current = null
    }
  }, [active])

  const line = training?.moves
  useEffect(() => {
    if (status !== "reply" || !line) return
    const timer = window.setTimeout(() => {
      const uci = pickReply(line, ply, known, Math.random())
      if (!uci) return
      const { from, to, promotion } = splitUci(uci)
      makeMove(from, to, promotion, game.fen)
    }, REPLY_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [status, line, ply, known, makeMove, game.fen])

  const setView = useCallback(
    (view: { boardFlipped: boolean; guessMode: boolean }) => {
      if (ui.boardFlipped !== view.boardFlipped) {
        uiDispatch({ type: "UI_TOGGLE_BOARD_FLIPPED" })
      }
      if (ui.guessMode !== view.guessMode) {
        uiDispatch({ type: "UI_TOGGLE_GUESS_MODE" })
      }
    },
    [ui.boardFlipped, ui.guessMode, uiDispatch]
  )

  const start = useCallback(
    ({ moves, opening }: TrainingLine, color: "w" | "b") => {
      const saved = training?.saved ?? {
        game,
        boardFlipped: ui.boardFlipped,
        guessMode: ui.guessMode,
      }
      if (engine.batch.status === "running") {
        engineDispatch({ type: "ENGINE_BATCH_CANCEL_REQUEST" })
      }
      engineDispatch({ type: "ENGINE_CONCEAL_ANALYSIS" })
      setView({ boardFlipped: color === "b", guessMode: true })
      newGame()
      setTraining({
        moves,
        opening,
        color,
        // A line of "1. e4" has nothing for Black to answer.
        free: moves.length < (color === "w" ? 1 : 2),
        missed: [],
        feedback: null,
        saved,
      })
    },
    [
      training?.saved,
      game,
      ui.boardFlipped,
      ui.guessMode,
      engine.batch.status,
      engineDispatch,
      setView,
      newGame,
    ]
  )

  const stop = useCallback(
    (guessMode?: boolean) => {
      if (!training) return
      const { saved } = training
      restoreState(saved.game)
      setView({
        boardFlipped: saved.boardFlipped,
        guessMode: guessMode ?? saved.guessMode,
      })
      setTraining(null)
    },
    [training, restoreState, setView]
  )

  const miss = useCallback(
    (
      kind: TrainingFeedback["kind"],
      tried = "",
      engine: TrainingFeedback["engine"] = null
    ) => {
      setTraining((current) => {
        if (!current) return current
        const uci = getAnswer(current.moves, ply, known)
        const san = uci && toSan(game.fen, uci)
        if (!uci || !san) return current
        return {
          ...current,
          missed: current.missed.includes(ply)
            ? current.missed
            : [...current.missed, ply],
          feedback: {
            fen: game.fen,
            kind,
            tried,
            answer: { uci, san },
            engine,
          },
        }
      })
    },
    [game.fen, known, ply]
  )

  const play = useCallback(
    (from: string, to: string, promotion?: string, shownFen?: string) => {
      if (!training || status !== "yours") return false
      if (shownFen !== undefined && shownFen !== game.fen) return false
      let move
      try {
        move = new Chess(game.fen).move({ from, to, promotion })
      } catch {
        return false
      }
      const check = checkMove(training.moves, ply, known, move.lan)
      if (check === "right") return makeMove(from, to, promotion, game.fen)
      if (check === "other") {
        miss(check, move.san)
        return false
      }

      const wasMissed = training.missed.includes(ply)
      miss(check, move.san, "checking")
      judgeRef.current ??= new MoveJudge()
      void judgeRef.current.isGood(game.fen, move.after).then((good) => {
        setTraining((current) => {
          const feedback = current?.feedback
          if (
            !current ||
            feedback?.engine !== "checking" ||
            feedback.fen !== game.fen ||
            feedback.tried !== move.san
          ) {
            return current
          }
          return {
            ...current,
            // A good move is not a mistake, even when the line goes elsewhere.
            missed:
              good && !wasMissed
                ? current.missed.filter((missed) => missed !== ply)
                : current.missed,
            feedback: { ...feedback, engine: good ? "good" : null },
          }
        })
      })
      return false
    },
    [training, status, game.fen, ply, known, makeMove, miss]
  )

  const value = useMemo<TrainingContextValue>(() => {
    // Feedback goes away with its position.
    const shown =
      training?.feedback && training.feedback.fen !== game.fen
        ? { ...training, feedback: null }
        : training
    return {
      training: shown,
      status,
      canContinue: status === "done" && known.length > 0,
      start,
      restart: (color) => training && start(training, color ?? training.color),
      goOn: () =>
        setTraining((current) => current && { ...current, free: true }),
      showAnswer: () => {
        if (status === "yours") miss("hint")
      },
      play,
      stop,
      discard: () => setTraining(null),
    }
  }, [training, game.fen, status, known, start, miss, play, stop])

  return (
    <TrainingContext.Provider value={value}>
      {children}
    </TrainingContext.Provider>
  )
}

/** Without a provider, as in the tests of a component, no training is on. */
export function useTraining() {
  return useContext(TrainingContext)
}
