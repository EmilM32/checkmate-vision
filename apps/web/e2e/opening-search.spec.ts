import { expect, test, type Page } from "@playwright/test"

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).filter({ visible: true })
const field = (page: Page) => page.getByRole("combobox")
const options = (page: Page) => page.getByRole("option")
const piece = (page: Page, square: string) =>
  page.locator(`[data-square="${square}"] [data-piece]`)

async function open(page: Page, path = "/") {
  await page.goto(path)
  await expect(page.locator("[data-piece]").first()).toBeVisible()
}

async function openSearch(page: Page) {
  await button(page, "Więcej opcji").click()
  await page.getByRole("menuitem", { name: "Znajdź otwarcie" }).click()
  await expect(field(page)).toBeFocused()
}

test("puts an opening on the board with the keyboard", async ({ page }) => {
  await open(page)
  await openSearch(page)
  await field(page).pressSequentially("b12")
  await expect(options(page).first()).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("ArrowDown")
  await expect(options(page).nth(1)).toHaveAttribute("aria-selected", "true")
  await expect(options(page).nth(1)).toContainText("Advance Variation")
  // Up from the first one goes to the last, which has to scroll into view.
  await page.keyboard.press("ArrowUp")
  await page.keyboard.press("ArrowUp")
  await expect(options(page).last()).toBeInViewport()
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")

  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(button(page, "Więcej opcji")).toBeFocused()
  await expect(
    page.getByTestId("opening-name").filter({ visible: true })
  ).toContainText("Obrona Caro-Kann")
  await expect(piece(page, "e5")).toBeVisible()
})

test("keeps the loaded game", async ({ page }) => {
  await open(page, "/?sample=1")
  const before = await page.evaluate(() => document.title)
  await openSearch(page)
  await field(page).fill("hiszpanska")
  await options(page).first().click()

  await expect(piece(page, "b5")).toBeVisible()
  expect(await page.evaluate(() => document.title)).toBe(before)
  const saved = () =>
    page.evaluate(() => {
      const session = Object.values(localStorage).find((value) =>
        value.includes('"history"')
      )
      const { game } = JSON.parse(session ?? "{}")
      return [game?.history.length, game?.variation?.moves.at(-1)?.san]
    })
  await expect.poll(saved).toEqual([expect.any(Number), "Bb5"])
  expect((await saved())[0]).toBeGreaterThan(20)
})

test("asks before it replaces a position from FEN", async ({ page }) => {
  await open(page)
  await page.getByRole("button", { name: "Ustaw pozycję z FEN" }).click()
  await page
    .locator("input.font-mono:visible")
    .first()
    .fill("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1")
  await page.getByRole("button", { name: "Ustaw FEN", exact: true }).click()
  await expect(page.locator("main section [data-piece]")).toHaveCount(3)

  await openSearch(page)
  await field(page).fill("C50")
  await expect(options(page).first()).toBeVisible()
  await page.keyboard.press("Enter")
  await expect(button(page, "Wróć do wyników")).toBeFocused()
  await page.keyboard.press("Enter")
  // The query is still there.
  await expect(field(page)).toHaveValue("C50")
  await expect(field(page)).toBeFocused()
  await expect(page.locator("main section [data-piece]")).toHaveCount(3)

  await page.keyboard.press("Enter")
  await button(page, "Pokaż otwarcie").click()
  await expect(piece(page, "c4")).toBeVisible()
})

test("says when nothing is found", async ({ page }) => {
  await open(page)
  await openSearch(page)
  await field(page).fill("zzz")
  await expect(page.getByText("Brak takiego otwarcia")).toBeVisible()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(button(page, "Więcej opcji")).toBeFocused()
})

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 360, height: 740 },
    hasTouch: true,
    isMobile: true,
  })

  test("finds an opening with a tap", async ({ page }) => {
    await open(page)
    await button(page, "Więcej opcji").tap()
    await page.getByRole("menuitem", { name: "Znajdź otwarcie" }).tap()
    await field(page).fill("caro")
    const option = options(page).first()
    await expect(option).toContainText("Obrona Caro-Kann")
    expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    // The keyboard takes the lower part of the screen.
    const dialog = (await page.getByRole("dialog").boundingBox())!
    expect(dialog.x).toBeGreaterThanOrEqual(0)
    expect(dialog.x + dialog.width).toBeLessThanOrEqual(360)
    expect(dialog.y + dialog.height).toBeLessThanOrEqual(740 * 0.6)
    await option.tap()
    await expect(piece(page, "c6")).toBeVisible()
  })
})
