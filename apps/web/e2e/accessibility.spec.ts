import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Locator, type Page } from "@playwright/test"

const PGN = "1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#"
const SESSION_KEY = "checkmate-vision:session"
const RATINGS = [
  "brilliant",
  "great",
  "best",
  "good",
  "inaccuracy",
  "mistake",
  "blunder",
]

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).filter({ visible: true })

const pgnField = (page: Page) => page.locator("textarea:visible").first()

const panel = (page: Page) => page.getByRole("region", { name: "Analiza" })

async function open(page: Page) {
  await page.goto("/")
  await expect(page.locator("[data-piece]").first()).toBeVisible()
}

// axe cannot tell the contrast of text over a gradient, and the page has a
// faint one behind everything. Fades would be measured halfway.
async function settleStyles(page: Page) {
  await page.addStyleTag({
    content:
      "body{background-image:none!important}*{animation:none!important;transition:none!important}",
  })
  await page.waitForTimeout(400)
}

async function expectNoViolations(page: Page, state: string) {
  await settleStyles(page)
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze()
  const found = violations.flatMap(({ id, nodes }) =>
    nodes.map((node) => `${id}: ${node.target.join(" ")}`)
  )
  expect(found, state).toEqual([])
}

/**
 * Lowest contrast between a control's own text and its background. The rating
 * symbols are hidden from screen readers, so axe does not look at them.
 */
function lowestContrast(control: Locator) {
  return control.evaluate((el) => {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 1
    const context = canvas.getContext("2d", { willReadFrequently: true })!
    const luminance = (color: string) => {
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
      const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((v) =>
        v / 255 <= 0.04045
          ? v / 255 / 12.92
          : ((v / 255 + 0.055) / 1.055) ** 2.4
      )
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const background = luminance(getComputedStyle(el).backgroundColor)
    const texts = [el, ...el.querySelectorAll("*")].filter((node) =>
      [...node.childNodes].some((n) => n.nodeType === 3 && n.textContent)
    )
    return Math.min(
      ...texts.map((node) => {
        const text = luminance(getComputedStyle(node).color)
        return (
          (Math.max(text, background) + 0.05) /
          (Math.min(text, background) + 0.05)
        )
      })
    )
  })
}

for (const width of [1440, 390]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test.describe(`axe, ${width}px, ${colorScheme}`, () => {
      const phone = width < 1024
      test.use({
        viewport: { width, height: phone ? 844 : 900 },
        hasTouch: phone,
        isMobile: phone,
        colorScheme,
        contextOptions: { reducedMotion: "reduce" },
      })

      test("finds no A or AA violations", async ({ page }) => {
        test.slow()
        await open(page)
        await expectNoViolations(page, "start")

        await button(page, "Pomoc: narzędzia i heatmapa").click()
        await expect(page.getByRole("dialog")).toBeVisible()
        await expectNoViolations(page, "help")
        await page.keyboard.press("Escape")

        await pgnField(page).fill(PGN)
        await button(page, "Wczytaj PGN").click()
        await expect(button(page, "Analizuj partię")).toBeEnabled()
        await expectNoViolations(page, "game loaded")

        await button(page, "Importuj partię").click()
        await expect(pgnField(page)).toBeVisible()
        await expectNoViolations(page, "import open")

        await button(page, "Więcej opcji").click()
        await expect(page.getByRole("menu")).toBeVisible()
        await expectNoViolations(page, "menu")
        await page.keyboard.press("Escape")

        await button(page, "Analizuj partię").click()
        await expect(button(page, "Analizuj ponownie")).toBeVisible({
          timeout: 30_000,
        })
        await expectNoViolations(page, "game analysed")

        if (!phone) {
          await button(page, "Otwarcia").click()
          await expect(page.getByTestId("opening-frame")).toBeVisible()
          await expectNoViolations(page, "frame past the known lines")
          await button(page, "Pierwszy ruch").click()
          await button(page, "Silnik").click()
          await expect(
            page.locator("[data-testid=opening-tile][data-engine]").first()
          ).toBeVisible()
          await expectNoViolations(page, "frame with openings")
          await button(page, "Silnik").click()
          await button(page, "Ostatni ruch").click()
          await button(page, "Otwarcia").click()
        }

        await button(page, "Więcej opcji").click()
        await page.getByRole("menuitem", { name: "Znajdź otwarcie" }).click()
        await page.getByRole("combobox").fill("Caro-Kann")
        await expect(page.getByRole("option").first()).toBeVisible()
        await expectNoViolations(page, "search for an opening")
        await page.keyboard.press("Escape")
        await expect(page.getByRole("dialog")).toBeHidden()

        if (phone) {
          await button(page, "Silnik").click()
          await page.getByRole("tab", { name: "Otwarcia" }).click()
          await expect(page.getByTestId("opening-list")).toBeVisible()
          await expectNoViolations(page, "end of the known lines")
          await button(page, "Pierwszy ruch").click()
          await expect(
            page.locator("[data-testid=opening-list] [data-move=e2e4]")
          ).toBeVisible()
          await expect(
            page.getByTestId("opening-engine-rank").first()
          ).toBeVisible()
          await expectNoViolations(page, "list of openings")
          await page.getByRole("tab", { name: "Analiza" }).click()
          await button(page, "Silnik").click()

          await button(page, "Heatmapa").click()
          await button(page, "Więcej opcji").click()
          await expect(page.getByRole("menu")).toBeVisible()
          await expectNoViolations(page, "menu with the heatmap on")
          await page
            .getByRole("menuitemcheckbox", { name: "Tryb ćwiczenia" })
            .click()
          await expect(page.getByTestId("practice-badge")).toBeVisible()
          // The first position has no line to train.
          await button(page, "Następny ruch").click()
        } else {
          await page.getByRole("radio", { name: "Ćwiczenie" }).click()
        }
        await expect(
          page.getByTestId("training-setup").filter({ visible: true })
        ).toBeVisible()
        await expectNoViolations(page, "practice")
        await button(page, "Zacznij trening").click()
        await button(page, "Pokaż ruch").click()
        await expect(
          page.getByTestId("training-card").filter({ visible: true })
        ).toContainText("Tu gra się")
        await expectNoViolations(page, "training")
        await page.locator('[data-cell="e2"]').focus()
        await page.keyboard.press("Enter")
        await expect(page.getByTestId("move-hints")).toBeVisible()
        await expectNoViolations(page, "piece picked up with the keyboard")
      })

      test("every rating is readable on the selected move", async ({
        page,
      }) => {
        await open(page)
        await pgnField(page).fill(PGN)
        await button(page, "Wczytaj PGN").click()
        await expect
          .poll(() =>
            page.evaluate((k) => localStorage.getItem(k), SESSION_KEY)
          )
          .toContain("Qxf7#")
        const saved = await page.evaluate(
          ([key, ratings]) => {
            const session = JSON.parse(localStorage.getItem(key)!)
            session.game.history.forEach(
              (move: Record<string, unknown>, i: number) => {
                move.classification = ratings[i]
                move.scoreBefore = { type: "cp", value: 0 }
                move.scoreAfter = { type: "cp", value: 0 }
                move.delta = 0
              }
            )
            return JSON.stringify(session)
          },
          [SESSION_KEY, RATINGS] as const
        )
        await page.addInitScript(
          ([key, value]) => localStorage.setItem(key, value),
          [SESSION_KEY, saved] as const
        )
        await page.reload()
        if (phone) await page.getByRole("tab", { name: "Ruchy" }).click()
        const list = page.locator("[data-testid=move-list]:visible")
        await expect(list.getByRole("button")).toHaveCount(RATINGS.length)
        await settleStyles(page)
        for (const move of await list.getByRole("button").all()) {
          await move.click()
          await expect(move).toHaveAttribute("aria-current", "step")
          expect(
            await lowestContrast(move),
            await move.innerText()
          ).toBeGreaterThanOrEqual(4.5)
        }
      })
    })
  }
}

test.describe("keyboard focus", () => {
  test("stays in the panel when its button goes away", async ({ page }) => {
    await open(page)
    await pgnField(page).fill(PGN)
    await button(page, "Wczytaj PGN").focus()
    await page.keyboard.press("Enter")
    await expect(button(page, "Analizuj partię")).toBeEnabled()
    await expect(panel(page)).toBeFocused()

    await button(page, "Analizuj partię").click()
    await button(page, "Przerwij").focus()
    await page.keyboard.press("Enter")
    await expect(button(page, "Przerwij")).toHaveCount(0)
    await expect(panel(page)).toBeFocused()
    await expect(
      panel(page)
        .getByRole("status")
        .filter({ hasText: "Analiza partii przerwana" })
    ).toBeVisible()
  })

  test("shows on a field with an error", async ({ page }) => {
    await open(page)
    await pgnField(page).fill("to nie jest PGN")
    await button(page, "Wczytaj PGN").click()
    await expect(page.getByText("Nieprawidłowy format PGN.")).toBeVisible()
    await settleStyles(page)
    const ring = () =>
      pgnField(page).evaluate((el) => getComputedStyle(el).boxShadow)
    const without = await ring()
    await pgnField(page).focus()
    await expect.poll(ring).not.toBe(without)
  })
})

test("help fits the window at 200% zoom and scrolls with the keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 720, height: 450 })
  await open(page)
  await button(page, "Pomoc: narzędzia i heatmapa").click()
  const help = page.getByRole("dialog", { name: "Pomoc: narzędzia i heatmapa" })
  await expect(help).toBeFocused()
  await expect(help).toBeInViewport({ ratio: 0.99 })
  await page.keyboard.press("PageDown")
  await expect
    .poll(() => help.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)
})
