"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { DEFAULT_POSITION } from "chess.js"
import { AnimatePresence, motion } from "framer-motion"
import { Card, CardContent } from "@workspace/ui/components/card"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"

import { OpeningList } from "@/components/analysis/opening-list"
import { MovesSection } from "@/components/analysis/moves-section"
import { EvalBar } from "@/components/analysis/eval-bar"
import { LazyEvalChart } from "@/components/analysis/lazy-eval-chart"
import { MoveInput } from "@/components/board/move-input"
import { OpeningFrame } from "@/components/board/opening-frame"
import { PlayerBar } from "@/components/board/player-bar"
import { VariationUndo } from "@/components/board/variation-undo"
import { AnalysisPanel } from "@/components/layout/analysis-panel"
import { PageHeader } from "@/components/layout/page-header"
import { BoardPanel } from "@/components/layout/board-panel"
import { GamePanel } from "@/components/layout/game-panel"
import { Toolbar } from "@/components/layout/toolbar"
import { NavigationControls } from "@/components/navigation/navigation-controls"
import { useTraining } from "@/context/training-context"
import { useBoardKeyboard } from "@/hooks/use-board-keyboard"
import { useEngine } from "@/hooks/use-engine"
import { useGame } from "@/hooks/use-game"
import { useI18n } from "@/hooks/use-i18n"
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion"
import { useUI } from "@/hooks/use-ui"
import { exportBoardToPng } from "@/lib/export/board-export"
import {
  clearPersistedSession,
  subscribeDiscardedSession,
  wasSessionDiscarded,
} from "@/lib/persistence/session-storage"

function useDiscardedSession() {
  return useSyncExternalStore(
    subscribeDiscardedSession,
    wasSessionDiscarded,
    () => false
  )
}

const MOBILE_TABS = ["analysis", "moves", "openings", "chart"] as const
type MobileTab = (typeof MOBILE_TABS)[number]

function MobileTabContent({ activeTab }: { activeTab: MobileTab }) {
  const { t } = useI18n()

  if (activeTab === "analysis") {
    return <AnalysisPanel />
  }

  if (activeTab === "moves") {
    return (
      <Card className="h-[min(60svh,28rem)] overflow-hidden py-0">
        {/* The tab already shows the name. */}
        <h2 className="sr-only">{t("common.moveList")}</h2>
        <CardContent className="h-full p-3">
          <MovesSection />
        </CardContent>
      </Card>
    )
  }

  if (activeTab === "openings") {
    return (
      <Card className="h-[min(60svh,28rem)] overflow-hidden py-0">
        <CardContent className="h-full p-3">
          <OpeningList />
        </CardContent>
      </Card>
    )
  }

  return <LazyEvalChart />
}

export function MainLayout() {
  const { t } = useI18n()
  const [mobileTab, setMobileTab] = useState<MobileTab>("analysis")
  const boardExportRef = useRef<HTMLElement>(null)
  const openingFrameRef = useRef<HTMLDivElement>(null)
  // Moves are made on the board, so the field is opened on demand. There is
  // one under the board from lg up and one below the toolbar on a phone.
  const [moveInputOpen, setMoveInputOpen] = useState(false)
  const wideMoveInputRef = useRef<HTMLInputElement>(null)
  const phoneMoveInputRef = useRef<HTMLInputElement>(null)

  const { state: gameState, newGame } = useGame()
  useBoardKeyboard()
  const { resetEngine } = useEngine()
  const { state: uiState, dispatch: uiDispatch } = useUI()
  const reduceMotion = usePrefersReducedMotion()
  const sessionDiscarded = useDiscardedSession()

  const handleExport = useCallback(async () => {
    if (!boardExportRef.current) return

    try {
      await exportBoardToPng(boardExportRef.current)
    } catch {
      // Ignore export failures in UI.
    }
  }, [])

  const { training, discard: discardTraining } = useTraining()

  // On a phone the start button is under the board, maybe off the screen.
  const isTraining = training !== null
  useEffect(() => {
    if (isTraining) boardExportRef.current?.scrollIntoView({ block: "nearest" })
  }, [isTraining])

  const handleNewAnalysis = useCallback(() => {
    discardTraining()
    newGame()
    resetEngine()
    uiDispatch({ type: "UI_RESET" })
    clearPersistedSession()
  }, [discardTraining, newGame, resetEngine, uiDispatch])

  const confirmNewAnalysis =
    training !== null ||
    gameState.history.length > 0 ||
    gameState.fen !== DEFAULT_POSITION

  const topPlayerColor = uiState.boardFlipped ? "white" : "black"
  const bottomPlayerColor = uiState.boardFlipped ? "black" : "white"
  const framed = uiState.showOpenings

  return (
    <main
      className={
        sessionDiscarded
          ? "flex min-h-svh flex-col gap-3 p-2 md:p-4 lg:h-svh lg:overflow-hidden lg:p-5"
          : "min-h-svh p-2 md:p-4 lg:h-svh lg:overflow-hidden lg:p-5"
      }
    >
      <PageHeader />
      {sessionDiscarded ? (
        <p
          role="status"
          className="shrink-0 rounded-md border border-border/60 bg-muted/25 p-2 text-sm leading-snug text-muted-foreground"
        >
          {t("session.restoreFailed")}
        </p>
      ) : null}
      <div
        data-testid="layout-shell"
        className={
          sessionDiscarded
            ? "flex min-h-0 w-full flex-1 flex-col gap-3 lg:flex-row lg:items-stretch lg:justify-center lg:gap-4"
            : "flex w-full flex-col gap-3 lg:h-full lg:flex-row lg:items-stretch lg:justify-center lg:gap-4"
        }
      >
        {/* Wide screens: chart and moves left of the board. */}
        <div className="hidden w-64 shrink-0 min-[1800px]:w-96 xl:block 2xl:w-80">
          <GamePanel />
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
          <div className="flex min-h-0 min-w-0 flex-1 gap-4">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {/* Size container: the board group takes the largest square
                  that fits next to the eval bar (w-7, below lg with a 4px
                  gap) and between the two
                  player bars (h-9 each) and, from lg, the controls
                  (6.25rem: navigation, gap, toolbar), whatever the rest of
                  the layout. The frame with openings adds 37px (its strip
                  and a gap) on each side; the navigation then shares a row
                  with the player bar, and the move field with the toolbar.
                  Below lg the page scrolls instead: the board follows the
                  width, capped so it stays within the viewport height
                  together with the bars and the controls under it. */}
              <div className="[container-type:inline-size] flex justify-center lg:[container-type:size] lg:min-h-0 lg:flex-1 lg:items-center">
                <div
                  className={`flex w-[min(100cqw,calc(100svh-9rem+2rem))] flex-col ${
                    framed
                      ? "lg:w-[min(100cqw,calc(100cqh-6.25rem))]"
                      : "lg:w-[min(100cqw,calc(100cqh-9rem))]"
                  }`}
                >
                  <div
                    className={`flex items-center pl-8 ${
                      framed ? "lg:gap-2 lg:pl-0" : "lg:pl-7"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <PlayerBar color={topPlayerColor} />
                    </div>
                    {framed ? (
                      <div className="hidden lg:block">
                        <VariationUndo returnFocusRef={openingFrameRef} />
                      </div>
                    ) : null}
                  </div>
                  <div
                    className={`relative flex items-stretch ${
                      framed ? "lg:p-[37px]" : ""
                    }`}
                  >
                    {framed ? <OpeningFrame areaRef={openingFrameRef} /> : null}
                    <EvalBar />
                    <div className="min-w-0 flex-1">
                      <BoardPanel exportRef={boardExportRef} />
                    </div>
                  </div>
                  <div
                    className={`flex items-center pl-8 ${
                      framed ? "lg:h-11 lg:gap-4 lg:pl-0" : "lg:pl-7"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <PlayerBar color={bottomPlayerColor} />
                    </div>
                    {framed ? (
                      <div className="hidden lg:block">
                        <NavigationControls />
                      </div>
                    ) : null}
                  </div>
                  {/* Controls span the board: navigation centered with the
                      move field on its left, toolbar on the right. */}
                  <div
                    className={`hidden gap-x-2 gap-y-1 lg:grid ${
                      framed
                        ? `w-min min-w-full self-center pt-1 ${
                            // In a low window the row is wider than the frame.
                            moveInputOpen
                              ? "grid-cols-[minmax(9rem,1fr)_auto]"
                              : "grid-cols-[minmax(0,1fr)_auto]"
                          }`
                        : "grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] pt-2 pl-7"
                    }`}
                  >
                    {/* The empty cell keeps the other controls in place. */}
                    {moveInputOpen ? (
                      <MoveInput
                        className="max-w-56"
                        inputRef={wideMoveInputRef}
                      />
                    ) : (
                      <span />
                    )}
                    {framed ? null : <NavigationControls />}
                    <div className={framed ? "" : "col-span-3"}>
                      <Toolbar
                        onExport={handleExport}
                        onNewAnalysis={handleNewAnalysis}
                        confirmNewAnalysis={confirmNewAnalysis}
                        moveInput={{
                          open: moveInputOpen,
                          onOpenChange: setMoveInputOpen,
                          ref: wideMoveInputRef,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex w-full flex-col items-center gap-2 px-1 py-1 lg:hidden">
                <NavigationControls />
                <Toolbar
                  onExport={handleExport}
                  onNewAnalysis={handleNewAnalysis}
                  confirmNewAnalysis={confirmNewAnalysis}
                  compact
                  moveInput={{
                    open: moveInputOpen,
                    onOpenChange: setMoveInputOpen,
                    ref: phoneMoveInputRef,
                  }}
                />
                {moveInputOpen ? (
                  <MoveInput
                    className="w-full max-w-sm"
                    inputRef={phoneMoveInputRef}
                  />
                ) : null}
              </div>

              {/* From lg to xl; below lg the chart is in its tab, and from xl
                  in the game panel. */}
              <AnimatePresence initial={false}>
                {uiState.showEvalChart ? (
                  <motion.div
                    key="eval-chart"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "9rem", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="hidden w-full overflow-hidden lg:block xl:hidden"
                  >
                    <LazyEvalChart />
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <div className="mt-2 lg:hidden">
                <Tabs
                  value={mobileTab}
                  onValueChange={(value) => setMobileTab(value as MobileTab)}
                  className="flex h-full w-full flex-col"
                >
                  <TabsList className="w-full shrink-0 p-0.5 group-data-horizontal/tabs:h-12">
                    <TabsTrigger value="analysis" className="h-full">
                      {t("common.analysis")}
                    </TabsTrigger>
                    <TabsTrigger value="moves" className="h-full">
                      {t("common.moves")}
                    </TabsTrigger>
                    <TabsTrigger value="openings" className="h-full">
                      {t("toolbar.openings")}
                    </TabsTrigger>
                    <TabsTrigger value="chart" className="h-full">
                      {t("common.chart")}
                    </TabsTrigger>
                  </TabsList>

                  {/* One panel for the active tab, so the old content can
                      leave before the new one enters. */}
                  <TabsContent value={mobileTab} tabIndex={-1} className="mt-3">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={mobileTab}
                        data-testid="mobile-tab-panel"
                        initial={
                          reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6 }
                        }
                        animate={
                          reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
                        }
                        exit={
                          reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }
                        }
                        transition={{ duration: 0.22, ease: "easeOut" }}
                        className="h-full"
                      >
                        <MobileTabContent activeTab={mobileTab} />
                      </motion.div>
                    </AnimatePresence>
                  </TabsContent>
                  {/* Empty and hidden, so every tab controls a panel that
                      exists. */}
                  {MOBILE_TABS.filter((tab) => tab !== mobileTab).map((tab) => (
                    <TabsContent key={tab} value={tab} />
                  ))}
                </Tabs>
              </div>
            </div>
          </div>
        </div>

        <div className="hidden w-85 shrink-0 min-[1800px]:w-96 lg:block">
          <div className="h-full overflow-y-auto pr-1">
            <AnalysisPanel />
          </div>
        </div>
      </div>
    </main>
  )
}
