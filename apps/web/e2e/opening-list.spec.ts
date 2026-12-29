import { expect, test, type Page } from "@playwright/test"

const list = (page: Page) => page.getByTestId("opening-list")
const row = (page: Page, uci: string) =>
  list(page).locator(`[data-move="${uci}"]`)
const board = (page: Page) => page.locator("main section").first()

for (const width of [360, 390]) {
  test.describe(`list of openings on a ${width}px phone`, () => {
    test.use({
      viewport: { width, height: 844 },
      hasTouch: true,
      isMobile: true,
    })

    test("plays the known moves and keeps the board", async ({ page }) => {
      await page.goto("/?sample=1")
      await expect(page.locator("[data-piece]").first()).toBeVisible()
      const before = (await board(page).boundingBox())!

      await page.getByRole("tab", { name: "Otwarcia" }).tap()
      await expect(list(page)).toContainText("Poza znanymi liniami")
      await list(page)
        .getByRole("button", { name: "Wróć do znanych linii" })
        .tap()
      await expect(row(page, "c7c6")).toBeVisible()

      await page.getByRole("button", { name: "Pierwszy ruch" }).tap()
      await expect(list(page).getByRole("listitem")).toHaveCount(20)
      const rows = await list(page)
        .getByRole("listitem")
        .evaluateAll((items) =>
          items.map((item) => item.getBoundingClientRect().height)
        )
      expect(Math.min(...rows)).toBeGreaterThanOrEqual(44)

      // The list has moved on to the replies, back at its top.
      await row(page, "g2g4").tap()
      await expect(row(page, "d7d5")).toBeInViewport()
      expect(
        await list(page)
          .locator("ul")
          .evaluate((node) => node.scrollTop)
      ).toBe(0)

      // Another first move takes the place of 1. g4.
      await page.getByRole("button", { name: "Pierwszy ruch" }).tap()
      await expect(row(page, "e2e4")).toBeVisible()
      const top = (await list(page).locator("ul").boundingBox())!
      await row(page, "d2d4").tap()
      await expect(row(page, "d7d5")).toBeVisible()
      // The same first move as in the game: nothing was replaced.
      await page.getByRole("button", { name: "Pierwszy ruch" }).tap()
      await row(page, "c2c4").tap()
      await expect(list(page)).toContainText("Zastąpiono wariant")
      expect((await list(page).locator("ul").boundingBox())!.y).toBeCloseTo(
        top.y,
        0
      )
      await list(page).getByRole("button", { name: "Cofnij" }).tap()
      await expect(row(page, "e2e4")).toBeVisible()

      const after = (await board(page).boundingBox())!
      expect(after.width).toBe(before.width)
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        )
      ).toBeLessThanOrEqual(0)
    })
  })
}
