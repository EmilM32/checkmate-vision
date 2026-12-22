"use client"

import { Button } from "@workspace/ui/components/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { cn } from "@workspace/ui/lib/utils"
import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"

import { useI18n } from "@/hooks/use-i18n"

export function ThemeToggle({ className }: { className?: string }) {
  const { t } = useI18n()
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "size-7 shrink-0 focus-visible:ring-foreground/80 touch-or-narrow:size-11",
            className
          )}
          aria-label={t("theme.toggle")}
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          {/* Both icons render; CSS picks one, so server and client
              markup match before the theme is known. */}
          <Moon className="size-3.5 dark:hidden" />
          <Sun className="hidden size-3.5 dark:block" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{t("theme.toggleHint")}</TooltipContent>
    </Tooltip>
  )
}
