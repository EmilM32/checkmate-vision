import type { Metadata } from "next"
import { Geist_Mono, Outfit } from "next/font/google"
import { TooltipProvider } from "@workspace/ui/components/tooltip"

import "@workspace/ui/globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { I18nProvider } from "@/context/i18n-context"
import { getDictionary } from "@/i18n/get-dictionary"
import { resolveRequestLocale } from "@/i18n/resolve-locale"
import type { Locale } from "@/i18n/config"
import { SITE_URL } from "@/lib/site"
import { cn } from "@workspace/ui/lib/utils"

const OPEN_GRAPH_LOCALES: Record<Locale, string> = {
  en: "en_US",
  pl: "pl_PL",
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await resolveRequestLocale()
  const { title, description } = getDictionary(locale).meta

  return {
    // Link previews need absolute addresses. They always lead to the public
    // app, also from a preview deployment, which requires signing in.
    metadataBase: new URL(SITE_URL),
    title,
    description,
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      siteName: "CheckMate Vision",
      url: "/",
      locale: OPEN_GRAPH_LOCALES[locale],
      title,
      description,
    },
    twitter: { card: "summary_large_image" },
  }
}

const outfit = Outfit({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
})

const fontMono = Geist_Mono({
  subsets: ["latin", "latin-ext"],
  variable: "--font-mono",
})

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const locale = await resolveRequestLocale()
  const dictionary = getDictionary(locale)

  return (
    <html
      lang={locale}
      suppressHydrationWarning
      className={cn(
        "antialiased lg:h-svh lg:overflow-hidden",
        fontMono.variable,
        "font-sans",
        outfit.variable
      )}
    >
      <body suppressHydrationWarning className="lg:h-svh lg:overflow-hidden">
        <I18nProvider locale={locale} dictionary={dictionary}>
          <ThemeProvider>
            <TooltipProvider>{children}</TooltipProvider>
          </ThemeProvider>
        </I18nProvider>
      </body>
    </html>
  )
}
