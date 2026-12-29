import type { Locale } from "@/i18n/config"

// The best known families. Variations and the rest stay in English, as in the
// Lichess set.
const POLISH_FAMILIES: Record<string, string> = {
  "Alekhine Defense": "Obrona Alechina",
  "Benko Gambit": "Gambit wołżański",
  "Benko Gambit Accepted": "Gambit wołżański przyjęty",
  "Benko Gambit Declined": "Gambit wołżański nieprzyjęty",
  "Benoni Defense": "Obrona Benoni",
  "Bird Opening": "Debiut Birda",
  "Bishop's Opening": "Debiut gońca",
  "Blackmar-Diemer Gambit": "Gambit Blackmara-Diemera",
  "Blackmar-Diemer Gambit Accepted": "Gambit Blackmara-Diemera przyjęty",
  "Blackmar-Diemer Gambit Declined": "Gambit Blackmara-Diemera nieprzyjęty",
  "Bogo-Indian Defense": "Obrona bogoindyjska",
  "Caro-Kann Defense": "Obrona Caro-Kann",
  "Catalan Opening": "Partia katalońska",
  "Danish Gambit": "Gambit duński",
  "Danish Gambit Accepted": "Gambit duński przyjęty",
  "Danish Gambit Declined": "Gambit duński nieprzyjęty",
  "Dutch Defense": "Obrona holenderska",
  "English Opening": "Partia angielska",
  "Four Knights Game": "Debiut czterech skoczków",
  "French Defense": "Obrona francuska",
  "Grob Opening": "Debiut Groba",
  "Grünfeld Defense": "Obrona Grünfelda",
  "Indian Defense": "Obrona indyjska",
  "Italian Game": "Partia włoska",
  "King's Gambit": "Gambit królewski",
  "King's Gambit Accepted": "Gambit królewski przyjęty",
  "King's Gambit Declined": "Gambit królewski nieprzyjęty",
  "King's Indian Attack": "Atak królewsko-indyjski",
  "King's Indian Defense": "Obrona królewsko-indyjska",
  "King's Knight Opening": "Debiut skoczka królewskiego",
  "King's Pawn Game": "Debiut piona królewskiego",
  "King's Pawn Opening": "Debiut piona królewskiego",
  "Latvian Gambit": "Gambit łotewski",
  "Latvian Gambit Accepted": "Gambit łotewski przyjęty",
  "London System": "System londyński",
  "Modern Defense": "Obrona nowoczesna",
  "Nimzo-Indian Defense": "Obrona nimzoindyjska",
  "Nimzowitsch Defense": "Obrona Nimzowitscha",
  "Old Indian Defense": "Obrona staroindyjska",
  "Owen Defense": "Obrona Owena",
  "Petrov's Defense": "Obrona rosyjska",
  "Philidor Defense": "Obrona Philidora",
  "Pirc Defense": "Obrona Pirca",
  "Polish Opening": "Debiut Sokolskiego",
  "Ponziani Opening": "Debiut Ponzianiego",
  "Queen's Gambit": "Gambit hetmański",
  "Queen's Gambit Accepted": "Gambit hetmański przyjęty",
  "Queen's Gambit Declined": "Gambit hetmański nieprzyjęty",
  "Queen's Indian Defense": "Obrona hetmańsko-indyjska",
  "Queen's Pawn Game": "Debiut piona hetmańskiego",
  "Ruy Lopez": "Partia hiszpańska",
  "Réti Opening": "Debiut Rétiego",
  "Scandinavian Defense": "Obrona skandynawska",
  "Scotch Game": "Partia szkocka",
  "Semi-Slav Defense": "Obrona półsłowiańska",
  "Sicilian Defense": "Obrona sycylijska",
  "Slav Defense": "Obrona słowiańska",
  "Tarrasch Defense": "Obrona Tarrascha",
  "Three Knights Opening": "Debiut trzech skoczków",
  "Trompowsky Attack": "Atak Trompowskiego",
  "Vienna Gambit": "Gambit wiedeński",
  "Vienna Game": "Partia wiedeńska",
  "Zukertort Opening": "Debiut Zukertorta",
}

export const TRANSLATED_FAMILIES = Object.keys(POLISH_FAMILIES)

export type OpeningName = {
  family: string
  /** The family has a name in the language of the interface. */
  translated: boolean
  /** Always in English, or empty for the family itself. */
  variation: string
}

/**
 * "Ruy Lopez: Berlin Defense" and "London System, with Be2" both start with
 * the family.
 */
export function getOpeningName(name: string, locale: Locale): OpeningName {
  const [, english = name, variation = ""] =
    /^(.+?)(?:: |, )(.+)$/.exec(name) ?? []
  const polish = POLISH_FAMILIES[english]
  if (locale === "pl" && polish) {
    return { family: polish, translated: true, variation }
  }
  return { family: english, translated: locale === "en", variation }
}
