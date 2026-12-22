import type { Locale } from "@/i18n/config"

export type PluralForm = "one" | "few" | "many"

/** Which form of a counted noun to use: "1 błąd", "3 błędy", "5 błędów". */
export function getPluralForm(locale: Locale, count: number): PluralForm {
  const rule = new Intl.PluralRules(locale).select(count)
  return rule === "one" || rule === "few" ? rule : "many"
}
