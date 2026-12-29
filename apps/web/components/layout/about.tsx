"use client"

import type { ReactNode } from "react"
import { ExternalLink } from "lucide-react"

import { useI18n } from "@/hooks/use-i18n"
import {
  ENGINE_LICENSE_URL,
  ENGINE_SOURCE_URL,
  ENGINE_VERSION,
} from "@/lib/engine/engine-url"

const REPOSITORY_URL = "https://github.com/EmilM32/checkmate-vision"
const OPENINGS_URL = "https://github.com/lichess-org/chess-openings"
const GAMES_URL = "https://database.lichess.org/"
const CC0_URL = "https://creativecommons.org/publicdomain/zero/1.0/"

function AboutLink({ href, children }: { href: string; children: ReactNode }) {
  const { t } = useI18n()

  return (
    <li>
      {/* A new tab, so a running analysis is not lost. */}
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-6 items-center gap-1.5 rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring pointer-coarse:min-h-11"
      >
        {children}
        <ExternalLink aria-hidden className="size-3 shrink-0" />
        <span className="sr-only">{t("about.newTab")}</span>
      </a>
    </li>
  )
}

/** Licenses of the app, the engine and the openings; shown in the help popover. */
export function About() {
  const { t } = useI18n()

  return (
    <div className="text-sm">
      <p className="font-semibold text-foreground">{t("about.title")}</p>

      <div className="mt-2 rounded-md border border-border/60 bg-muted/25 p-2 leading-snug text-muted-foreground">
        <p className="font-semibold text-foreground">CheckMate Vision</p>
        <p className="mt-1">{t("about.app")}</p>
        <ul className="mt-1">
          <AboutLink href={`${REPOSITORY_URL}/blob/main/LICENSE`}>
            {t("about.appLicense")}
          </AboutLink>
          <AboutLink href={REPOSITORY_URL}>{t("about.appSource")}</AboutLink>
        </ul>
      </div>

      <div className="mt-2 rounded-md border border-border/60 bg-muted/25 p-2 leading-snug text-muted-foreground">
        <p className="font-semibold text-foreground">
          Stockfish {ENGINE_VERSION}
        </p>
        <p className="mt-1">{t("about.engine")}</p>
        <ul className="mt-1">
          <AboutLink href={ENGINE_LICENSE_URL}>
            {t("about.engineLicense")}
          </AboutLink>
          <AboutLink href={ENGINE_SOURCE_URL}>
            {t("about.engineSource")}
          </AboutLink>
        </ul>
      </div>

      <div className="mt-2 rounded-md border border-border/60 bg-muted/25 p-2 leading-snug text-muted-foreground">
        <p className="font-semibold text-foreground">Lichess</p>
        <p className="mt-1">{t("about.openings")}</p>
        <ul className="mt-1">
          <AboutLink href={CC0_URL}>{t("about.openingsLicense")}</AboutLink>
          <AboutLink href={OPENINGS_URL}>{t("about.openingsSource")}</AboutLink>
          <AboutLink href={GAMES_URL}>{t("about.openingsGames")}</AboutLink>
        </ul>
      </div>
    </div>
  )
}
