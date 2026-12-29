import { expect, test, type Page } from "@playwright/test"

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).filter({ visible: true })
const setup = (page: Page) =>
  page.getByTestId("training-setup").filter({ visible: true })
const card = (page: Page) =>
  page.getByTestId("training-card").filter({ visible: true })
const square = (page: Page, name: string) =>
  page.locator(`main section [data-square="${name}"]`).first()
const piece = (page: Page, on: string, code: string) =>
  square(page, on).locator(`[data-piece="${code}"]`)

async function practice(page: Page, path = "/") {
  await page.goto(path)
  await expect(page.locator("[data-piece]").first()).toBeVisible()
  await page.getByRole("radio", { name: "Ćwiczenie" }).click()
}

async function choose(page: Page, query: string) {
  await button(page, "Wybierz otwarcie").click()
  await page.getByRole("combobox").fill(query)
  await page.getByRole("option").first().click()
}

async function play(page: Page, from: string, to: string) {
  await expect(card(page)).toHaveAttribute("data-status", "yours")
  await square(page, from).click()
  await square(page, to).click()
}

test("plays a line with White and with Black", async ({ page }) => {
  await practice(page)
  await expect(button(page, "Zacznij trening")).toBeDisabled()
  await choose(page, "C50")
  await expect(setup(page)).toContainText("Partia włoska")
  await button(page, "Zacznij trening").click()

  await play(page, "e2", "e4")
  await expect(piece(page, "e5", "bP")).toBeVisible()
  await play(page, "g1", "f3")
  await expect(piece(page, "c6", "bN")).toBeVisible()
  await play(page, "f1", "c4")
  await expect(card(page)).toContainText("Koniec tej linii.")
  await expect(card(page)).toContainText("Pomyłki: 0")

  await button(page, "Zagraj czarnymi").click()
  await expect(piece(page, "e4", "wP")).toBeVisible()
  // Black is at the bottom.
  const e8 = (await square(page, "e8").boundingBox())!
  const e1 = (await square(page, "e1").boundingBox())!
  expect(e8.y).toBeGreaterThan(e1.y)
  await play(page, "e7", "e5")
  await play(page, "b8", "c6")
  await expect(card(page)).toContainText("Koniec tej linii.")

  // On through the known lines.
  await button(page, "Graj dalej").click()
  await play(page, "g8", "f6")
  await expect(card(page)).toHaveAttribute("data-status", "yours")
  await expect(card(page)).toContainText("Dalej po znanych liniach")
})

test("shows the known move after a wrong one", async ({ page }) => {
  await practice(page)
  await choose(page, "C50")
  await button(page, "Zacznij trening").click()

  // Known, but not in this line.
  await play(page, "d2", "d4")
  await expect(card(page)).toContainText("d4 to znany ruch")
  await expect(card(page)).toContainText("e4. Spróbuj ponownie.")
  await expect(piece(page, "d2", "wP")).toBeVisible()
  await expect(card(page)).toContainText("Pomyłki: 1")
  await play(page, "e2", "e4")
  await expect(piece(page, "e5", "bP")).toBeVisible()
  await expect(card(page)).toContainText("Twój ruch.")

  // A blunder outside the known lines.
  await play(page, "f1", "a6")
  await expect(card(page)).toContainText("Tu gra się Nf3")
  await expect(card(page)).not.toContainText("Silnik sprawdza", {
    timeout: 20000,
  })
  await expect(card(page)).not.toContainText("to dobry ruch")
  await expect(card(page)).toContainText("Pomyłki: 2")

  await play(page, "g1", "f3")
  await button(page, "Pokaż ruch").click()
  await expect(card(page)).toContainText("Tu gra się Bc4.")
  await expect(card(page)).toContainText("Pomyłki: 3")
})

test("does not count a good move outside the known lines", async ({ page }) => {
  await practice(page)
  await choose(page, "C50")
  await button(page, "Zacznij trening").click()
  await play(page, "e2", "e4")
  await play(page, "g1", "f3")
  await expect(card(page)).toHaveAttribute("data-status", "yours")
  await play(page, "h2", "h3")
  await expect(card(page)).toContainText("h3 to dobry ruch", {
    timeout: 20000,
  })
  await expect(card(page)).toContainText("Pomyłki: 0")
  await expect(piece(page, "h2", "wP")).toBeVisible()
})

test("gives nothing away and brings the game back", async ({ page }) => {
  await practice(page, "/?sample=1")
  await button(page, "Silnik").click()
  await button(page, "Otwarcia").click()
  const fen = () =>
    page.getByTestId("board-position").first().getAttribute("data-fen")
  const before = await fen()

  await expect(setup(page)).toContainText("Linia z szachownicy")
  await expect(setup(page)).toContainText("Obrona Pirca")
  await button(page, "Zacznij trening").click()
  await expect(card(page)).toHaveAttribute("data-status", "yours")
  await expect(button(page, "Odkryj")).toHaveCount(0)
  await expect(page.locator("[data-testid=opening-tile]")).toHaveCount(0)
  await expect(page.getByText("Kontynuacje zakryte")).toBeVisible()
  await play(page, "e2", "e4")
  await expect(piece(page, "d6", "bP")).toBeVisible()

  // An earlier position is only to look at.
  await page.keyboard.press("ArrowLeft")
  await expect(card(page)).toHaveAttribute("data-status", "away")
  await button(page, "Wróć do treningu").click()
  await expect(card(page)).toHaveAttribute("data-status", "yours")

  // A reload has the game, not the training.
  await page.waitForTimeout(600)
  await page.reload()
  await expect.poll(fen).toBe(before)
  await expect(card(page)).toHaveCount(0)

  await button(page, "Zacznij trening").click()
  await play(page, "e2", "e4")
  await button(page, "Zakończ trening").click()
  await expect.poll(fen).toBe(before)
  await expect(page.getByRole("radio", { name: "Ćwiczenie" })).toBeChecked()

  await button(page, "Zacznij trening").click()
  await expect.poll(fen).not.toBe(before)
  await page.getByRole("radio", { name: "Analiza" }).click()
  await expect.poll(fen).toBe(before)
  await expect(page.getByRole("radio", { name: "Analiza" })).toBeChecked()
})

test("a new analysis and the search end a training", async ({ page }) => {
  await practice(page, "/?sample=1")
  await button(page, "Zacznij trening").click()
  await expect(card(page)).toHaveAttribute("data-status", "yours")

  await button(page, "Więcej opcji").click()
  await page.getByRole("menuitem", { name: "Znajdź otwarcie" }).click()
  await page.getByRole("combobox").fill("C60")
  await page.getByRole("option").first().click()
  await expect(card(page)).toHaveCount(0)
  await expect(piece(page, "b5", "wB")).toBeVisible()
  // The game from before is still in the list.
  await expect(
    page.getByText("Kasparov", { exact: false }).first()
  ).toBeVisible()

  await button(page, "Zacznij trening").click()
  await expect(card(page)).toHaveAttribute("data-status", "yours")
  await button(page, "Więcej opcji").click()
  await page.getByRole("menuitem", { name: "Nowa analiza" }).click()
  await page.getByRole("button", { name: "Zacznij od nowa" }).click()
  await expect(card(page)).toHaveCount(0)
  await expect(page.locator("main section [data-piece]")).toHaveCount(32)
})

test("takes typed moves", async ({ page }) => {
  await practice(page)
  await choose(page, "C50")
  await button(page, "Zacznij trening").click()
  await button(page, "Więcej opcji").click()
  await page.getByRole("menuitemcheckbox", { name: /Wpisz ruch/ }).click()
  const field = page.getByRole("textbox", { name: "Wpisz ruch" })
  await field.fill("d4")
  await field.press("Enter")
  await expect(card(page)).toContainText("d4 to znany ruch")
  await expect(field).toHaveValue("")
  await field.fill("e4")
  await field.press("Enter")
  await expect(piece(page, "e5", "bP")).toBeVisible()
})

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  test("trains with taps", async ({ page }) => {
    await page.goto("/?sample=1")
    await expect(page.locator("[data-piece]").first()).toBeVisible()
    await button(page, "Więcej opcji").tap()
    await page.getByRole("menuitemcheckbox", { name: "Tryb ćwiczenia" }).tap()
    await button(page, "Zacznij trening").tap()
    await expect(square(page, "a8")).toBeInViewport({ ratio: 1 })
    await expect(card(page)).toHaveAttribute("data-status", "yours")
    await square(page, "d2").tap()
    await square(page, "d4").tap()
    await expect(card(page)).toContainText("d4 to znany ruch")
    // The message is on the screen, under the board.
    await expect(card(page).getByRole("status")).toBeInViewport()
    await square(page, "e2").tap()
    await square(page, "e4").tap()
    await expect(piece(page, "d6", "bP")).toBeVisible()
  })
})
