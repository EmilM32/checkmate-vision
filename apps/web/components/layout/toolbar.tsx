"use client"

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"
import { Button } from "@workspace/ui/components/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import {
  BookOpen,
  ChartLine,
  Check,
  CircleHelp,
  Download,
  Ellipsis,
  FlipVertical,
  Languages,
  Layers,
  MoveRight,
  RotateCcw,
  Search,
} from "lucide-react"
import { Dialog, DropdownMenu } from "radix-ui"

import { HeatmapLegend } from "@/components/board/heatmap-legend"
import { About } from "@/components/layout/about"
import { AnalysisLegend } from "@/components/layout/analysis-legend"
import { OpeningSearch } from "@/components/layout/opening-search"
import { useI18n } from "@/hooks/use-i18n"
import { usePracticeMode } from "@/hooks/use-practice-mode"
import { useUI } from "@/hooks/use-ui"
import { SUPPORTED_LOCALES, type Locale } from "@/i18n/config"

type ToolbarProps = {
  onExport: () => void
  onNewAnalysis: () => void
  confirmNewAnalysis?: boolean
  /** The "Type a move" field, opened from the menu. */
  moveInput: {
    open: boolean
    onOpenChange: (open: boolean) => void
    ref: RefObject<HTMLInputElement | null>
  }
  /** Below lg: the mode and the heatmap labels are in the menu too. */
  compact?: boolean
}

const TOOLBAR_ITEMS = [
  { key: "heatmap", icon: Layers },
  { key: "arrows", icon: MoveRight },
  { key: "chart", icon: ChartLine },
  { key: "openings", icon: BookOpen },
  { key: "flip", icon: FlipVertical },
] as const

const focusRing =
  "focus-visible:!border-foreground focus-visible:!shadow-[0_0_0_3px_var(--foreground)]"

const fade =
  "data-[state=open]:animate-[cv-fade-in_150ms_ease-out] data-[state=closed]:animate-[cv-fade-out_100ms_ease-in]"

const menuItem =
  "flex min-h-9 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm outline-none select-none focus-visible:!shadow-[0_0_0_3px_var(--foreground)] pointer-coarse:min-h-11 pointer-fine:data-highlighted:bg-muted pointer-fine:data-highlighted:text-foreground"

const menuLabel =
  "flex items-center gap-2 px-3 py-1.5 text-xs text-muted-foreground"

const menuSeparator = "mx-3 my-1 h-px bg-border"

function MenuCheck() {
  return (
    <span className="flex size-[18px] items-center justify-center">
      <DropdownMenu.ItemIndicator>
        <Check className="size-4" />
      </DropdownMenu.ItemIndicator>
    </span>
  )
}

function WithTooltip({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  )
}

export function Toolbar({
  onExport,
  onNewAnalysis,
  confirmNewAnalysis = false,
  moveInput,
  compact = false,
}: ToolbarProps) {
  const { locale, setLocale, isSwitchingLocale, t } = useI18n()
  const { state: uiState, dispatch } = useUI()
  const { practice, setPractice } = usePracticeMode()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const focusMoveInput = useRef(false)
  const moreRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const dialogTimer = useRef(0)
  const heatmapLabelId = useId()
  const languageLabelId = useId()

  useEffect(
    () => () => {
      window.clearTimeout(dialogTimer.current)
    },
    []
  )

  const nextHeatmapMode = uiState.heatmapMode === "net" ? "split" : "net"
  const heatmapModeLabel =
    uiState.heatmapMode === "net"
      ? t("heatmap.modeNetShort")
      : t("heatmap.modeSplitShort")

  const isActive = (key: (typeof TOOLBAR_ITEMS)[number]["key"]) =>
    (key === "heatmap" && uiState.showHeatmap) ||
    (key === "arrows" && uiState.showArrows) ||
    (key === "chart" && uiState.showEvalChart) ||
    (key === "openings" && uiState.showOpenings) ||
    (key === "flip" && uiState.boardFlipped)

  // The menu has to close first.
  function openDialog(setOpen: (open: boolean) => void) {
    window.clearTimeout(dialogTimer.current)
    dialogTimer.current = window.setTimeout(() => setOpen(true), 0)
  }

  function selectNewAnalysis() {
    if (confirmNewAnalysis) openDialog(setConfirmOpen)
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-1 lg:flex-nowrap lg:justify-end">
      {TOOLBAR_ITEMS.map(({ key, icon: Icon }) => {
        const label = t(`toolbar.${key}`)
        const active = isActive(key)

        return (
          <WithTooltip key={key} label={label}>
            <Button
              type="button"
              variant={active ? "secondary" : "ghost"}
              size="icon"
              className={`size-11 lg:h-11 lg:w-auto lg:min-w-14 lg:flex-col lg:gap-0.5 lg:px-1 ${focusRing} ${
                active
                  ? "pointer-coarse:hover:!bg-secondary"
                  : "pointer-coarse:hover:!bg-transparent"
              } ${
                // Below lg the chart has its own tab under the board, and the
                // frame would make the board too small.
                key === "chart" || key === "openings"
                  ? "hidden lg:inline-flex"
                  : ""
              }`}
              aria-label={label}
              aria-pressed={active}
              onClick={() => {
                if (key === "heatmap") {
                  dispatch({ type: "UI_TOGGLE_HEATMAP" })
                  return
                }

                if (key === "arrows") {
                  dispatch({ type: "UI_TOGGLE_ARROWS" })
                  return
                }

                if (key === "chart") {
                  dispatch({ type: "UI_TOGGLE_EVAL_CHART" })
                  return
                }

                if (key === "openings") {
                  dispatch({ type: "UI_TOGGLE_OPENINGS" })
                  return
                }

                dispatch({ type: "UI_TOGGLE_BOARD_FLIPPED" })
              }}
            >
              <Icon className="size-[18px]" />
              <span
                className={`hidden text-xs leading-none lg:block ${
                  active ? "font-semibold" : ""
                }`}
              >
                {label}
              </span>
            </Button>
          </WithTooltip>
        )
      })}

      {!compact && uiState.showHeatmap ? (
        <WithTooltip label={t("heatmap.modeToggle")}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={`h-11 px-2 text-xs font-semibold tracking-wide uppercase pointer-coarse:min-w-11 pointer-coarse:hover:!bg-background dark:pointer-coarse:hover:!bg-transparent ${focusRing}`}
            onClick={() => {
              dispatch({
                type: "UI_SET_HEATMAP_MODE",
                payload: nextHeatmapMode,
              })
            }}
          >
            {heatmapModeLabel}
          </Button>
        </WithTooltip>
      ) : null}

      <Popover>
        <WithTooltip label={t("help.open")}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={`size-11 pointer-coarse:hover:!bg-transparent ${focusRing}`}
              aria-label={t("help.open")}
            >
              <CircleHelp className="size-5" />
            </Button>
          </PopoverTrigger>
        </WithTooltip>
        <PopoverContent
          side="top"
          align="end"
          // Long content: focusable, so the keyboard can scroll it.
          tabIndex={0}
          aria-label={t("help.open")}
          className="max-h-[min(70svh,36rem,var(--radix-popover-content-available-height))] space-y-4 overflow-y-auto focus-visible:ring-3 focus-visible:ring-ring"
        >
          <AnalysisLegend />
          <HeatmapLegend />
          <About />
        </PopoverContent>
      </Popover>

      {/* Not modal: a modal menu hides the page from screen readers but leaves
          its controls focusable. */}
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger asChild>
          <Button
            ref={moreRef}
            type="button"
            variant="ghost"
            size="icon"
            className={`size-11 pointer-coarse:hover:!bg-transparent ${focusRing}`}
            aria-label={t("toolbar.more")}
          >
            <Ellipsis className="size-5" />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            side="top"
            align="end"
            sideOffset={6}
            collisionPadding={8}
            className={`z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-44 overflow-y-auto rounded-2xl bg-popover p-1 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-hidden ${fade}`}
            onCloseAutoFocus={(event) => {
              if (!focusMoveInput.current) return
              focusMoveInput.current = false
              event.preventDefault()
              moveInput.ref.current?.focus()
            }}
          >
            {compact ? (
              <DropdownMenu.CheckboxItem
                checked={practice}
                onCheckedChange={setPractice}
                className={menuItem}
              >
                <MenuCheck />
                {t("toolbar.practiceMode")}
              </DropdownMenu.CheckboxItem>
            ) : null}
            <DropdownMenu.CheckboxItem
              checked={moveInput.open}
              onCheckedChange={(open) => {
                focusMoveInput.current = open
                moveInput.onOpenChange(open)
              }}
              className={menuItem}
            >
              <MenuCheck />
              {t("toolbar.moveInput")}
            </DropdownMenu.CheckboxItem>
            <DropdownMenu.Separator className={menuSeparator} />
            {compact && uiState.showHeatmap ? (
              <>
                <DropdownMenu.RadioGroup
                  value={uiState.heatmapMode}
                  onValueChange={(mode) =>
                    dispatch({
                      type: "UI_SET_HEATMAP_MODE",
                      payload: mode as typeof uiState.heatmapMode,
                    })
                  }
                  aria-labelledby={heatmapLabelId}
                >
                  <DropdownMenu.Label id={heatmapLabelId} className={menuLabel}>
                    <Layers className="size-[18px]" />
                    {t("toolbar.heatmap")}
                  </DropdownMenu.Label>
                  <DropdownMenu.RadioItem value="net" className={menuItem}>
                    <MenuCheck />
                    {t("heatmap.modeNetMenu")}
                  </DropdownMenu.RadioItem>
                  <DropdownMenu.RadioItem value="split" className={menuItem}>
                    <MenuCheck />
                    {t("heatmap.modeSplitMenu")}
                  </DropdownMenu.RadioItem>
                </DropdownMenu.RadioGroup>
                <DropdownMenu.Separator className={menuSeparator} />
              </>
            ) : null}
            <DropdownMenu.Item
              className={menuItem}
              onSelect={() => openDialog(setSearchOpen)}
            >
              <Search className="size-[18px]" />
              {t("toolbar.findOpening")}
            </DropdownMenu.Item>
            <DropdownMenu.Item className={menuItem} onSelect={onExport}>
              <Download className="size-[18px]" />
              {t("toolbar.export")}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={menuItem}
              onSelect={selectNewAnalysis}
            >
              <RotateCcw className="size-[18px]" />
              {t("toolbar.newAnalysis")}
            </DropdownMenu.Item>
            <DropdownMenu.Separator className={menuSeparator} />
            <DropdownMenu.RadioGroup
              value={locale}
              onValueChange={(next) => setLocale(next as Locale)}
              aria-labelledby={languageLabelId}
            >
              <DropdownMenu.Label id={languageLabelId} className={menuLabel}>
                <Languages className="size-[18px]" />
                {t("language.label")}
              </DropdownMenu.Label>
              {SUPPORTED_LOCALES.map((code) => (
                <DropdownMenu.RadioItem
                  key={code}
                  value={code}
                  lang={code}
                  disabled={isSwitchingLocale}
                  className={menuItem}
                >
                  <MenuCheck />
                  {t(`language.${code}`)}
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <Dialog.Root open={confirmOpen} onOpenChange={setConfirmOpen}>
        <Dialog.Portal>
          <Dialog.Overlay
            className={`fixed inset-0 z-50 bg-black/50 ${fade}`}
          />
          <Dialog.Content
            className={`fixed top-1/2 left-1/2 z-50 w-[min(360px,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-background p-5 text-foreground shadow-lg ring-1 ring-foreground/10 outline-hidden ${fade}`}
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              cancelRef.current?.focus({
                focusVisible: true,
              } as FocusOptions)
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              moreRef.current?.focus()
            }}
          >
            <Dialog.Title className="text-sm font-semibold">
              {t("newAnalysisDialog.title")}
            </Dialog.Title>
            <Dialog.Description className="mt-2 text-sm text-foreground">
              {t("newAnalysisDialog.body")}
            </Dialog.Description>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button
                ref={cancelRef}
                type="button"
                variant="outline"
                className={`h-9 px-4 pointer-coarse:h-11 pointer-coarse:min-w-11 ${focusRing}`}
                onClick={() => setConfirmOpen(false)}
              >
                {t("newAnalysisDialog.cancel")}
              </Button>
              <Button
                type="button"
                variant="destructive"
                className={`h-9 px-4 text-[#9f1239] dark:text-destructive pointer-coarse:h-11 pointer-coarse:min-w-11 ${focusRing}`}
                onClick={() => {
                  setConfirmOpen(false)
                  onNewAnalysis()
                }}
              >
                {t("newAnalysisDialog.confirm")}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={searchOpen} onOpenChange={setSearchOpen}>
        <Dialog.Portal>
          <Dialog.Overlay
            className={`fixed inset-0 z-50 bg-black/50 ${fade}`}
          />
          {/* Near the top and low enough to leave room for a phone keyboard. */}
          <Dialog.Content
            aria-describedby={undefined}
            className={`fixed top-3 left-1/2 z-50 flex max-h-[min(34rem,75svh)] w-[min(32rem,calc(100%-1.5rem))] -translate-x-1/2 flex-col rounded-2xl bg-background text-foreground shadow-lg ring-1 ring-foreground/10 outline-hidden md:top-[12svh] pointer-coarse:max-h-[55svh] ${fade}`}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              moreRef.current?.focus()
            }}
          >
            <OpeningSearch onClose={() => setSearchOpen(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
