"use client"

import { ModeSwitch } from "@/components/layout/mode-switch"
import { Preferences } from "@/components/layout/preferences"

export function PageHeader() {
  return (
    <header className="flex h-11 max-h-14 shrink-0 items-center gap-1 lg:hidden">
      <h1 className="shrink-0 font-heading text-sm leading-none font-semibold tracking-tight text-foreground">
        CheckMate Vision
      </h1>
      <ModeSwitch className="min-w-0 flex-1" />
      <Preferences compact />
    </header>
  )
}
