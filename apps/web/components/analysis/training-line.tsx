import { useI18n } from "@/hooks/use-i18n"
import { getOpeningName } from "@/lib/chess/opening-names"
import type { Opening } from "@/lib/chess/openings"

/** The name of the line in a training, on at most two rows. */
export function TrainingLineName({ opening }: { opening: Opening | null }) {
  const { t, locale } = useI18n()
  if (!opening) return <p className="text-sm">{t("training.unnamed")}</p>

  const name = getOpeningName(opening.name, locale)
  return (
    <div>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <span
          className="min-w-0 truncate"
          lang={name.translated ? undefined : "en"}
        >
          {name.family}
        </span>
        <span className="shrink-0 rounded bg-muted px-1.5 font-mono text-xs leading-5 font-normal">
          {opening.eco}
        </span>
      </p>
      {name.variation ? (
        <p className="line-clamp-2 text-xs" lang="en">
          {name.variation}
        </p>
      ) : null}
    </div>
  )
}
