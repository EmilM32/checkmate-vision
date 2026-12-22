"use client"

import { Button } from "@workspace/ui/components/button"

import { useI18n } from "@/hooks/use-i18n"

/** Shown in place of a part of the page whose code did not download. */
export function LoadError({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  const { t } = useI18n()

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-3 text-center text-sm text-destructive"
    >
      <span>{message}</span>
      <Button
        size="sm"
        variant="outline"
        className="h-11 shrink-0 text-foreground"
        onClick={onRetry}
      >
        {t("common.retry")}
      </Button>
    </div>
  )
}
