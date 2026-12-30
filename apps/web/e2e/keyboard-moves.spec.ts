import { expect, test, type Page } from "@playwright/test"

const board = (page: Page) => page.getByTestId("board-position")
const grid = (page: Page) => page.getByRole("grid", { name: "Szachownica" })
const cell = (page: Page, name: string) =>
  grid(page).locator(`[data-cell="${name}"]`)
const piece = (page: Page, on: string, code: string) =>
  board(page).locator(`[data-square="${on}"] [data-piece="${code}"]`)
const hints = (page: Page) => page.getByTestId("move-hints")
const message = (page: Page) => page.getByTestId("board-message")

async function press(page: Page, ...keys: string[]) {
  for (const key of keys) await page.keyboard.press(key)
}

async function openBoard(page: Page) {
  await page.goto("/")
  await expect(piece(page, "e2", "wP")).toBeVisible()
}

/** Goes to the board with Tab only. */
async function tabToBoard(page: Page) {
  for (let stop = 0; stop < 20; stop++) {
    await press(page, "Tab")
    if (await grid(page).locator(":focus").count()) return
  }
  throw new Error("Tab does not reach the board")
}

async function setFen(page: Page, fen: string) {
  await page.goto("/")
  await page.getByRole("button", { name: "Ustaw pozycję z FEN" }).click()
  await page.locator("input.font-mono:visible").first().fill(fen)
  await page.getByRole("button", { name: "Ustaw FEN", exact: true }).click()
  await expect(board(page)).toHaveAttribute(
    "data-fen",
    new RegExp(`^${fen.split(" ")[0]} `)
  )
}

test("plays moves on the board with the keyboard only", async ({ page }) => {
  await openBoard(page)
  await tabToBoard(page)
  await expect(cell(page, "e2")).toBeFocused()
  await expect(cell(page, "e2")).toHaveAccessibleName("e2, biały pionek")

  await press(page, "Enter")
  await expect(hints(page)).toHaveAttribute("data-selected", "e2")
  await expect(cell(page, "e2")).toHaveAttribute("aria-selected", "true")
  await expect(message(page)).toHaveText(
    "biały pionek e2. Możliwe pola: e3, e4"
  )
  await press(page, "ArrowUp", "ArrowUp")
  await expect(cell(page, "e4")).toHaveAccessibleName("e4, puste, możliwy ruch")
  await press(page, "Enter")
  await expect(piece(page, "e4", "wP")).toBeVisible()
  await expect(cell(page, "e4")).toBeFocused()
  await expect(message(page)).toHaveText("Białe: e4")

  // Space works too, and does not scroll the page.
  await press(page, "ArrowLeft", "ArrowUp", "ArrowUp", "ArrowUp", "Space")
  await expect(hints(page)).toHaveAttribute("data-selected", "d7")
  await press(page, "ArrowDown", "ArrowDown", "Space")
  await expect(piece(page, "d5", "bP")).toBeVisible()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)

  await press(page, "ArrowDown", "ArrowRight", "Enter", "ArrowUp", "ArrowLeft")
  await expect(cell(page, "d5")).toHaveAccessibleName(
    "d5, czarny pionek, możliwe bicie"
  )
  await press(page, "Enter")
  await expect(piece(page, "d5", "wP")).toBeVisible()
  await expect(message(page)).toHaveText("Białe: exd5")
})

test("the choice can be dropped, and says why a move is refused", async ({
  page,
}) => {
  await openBoard(page)
  await tabToBoard(page)
  await press(page, "Enter")
  await expect(hints(page)).toHaveCount(1)
  await press(page, "Escape")
  await expect(hints(page)).toHaveCount(0)
  await expect(message(page)).toHaveText("Bierka odłożona")
  await expect(cell(page, "e2")).toBeFocused()

  await press(page, "Enter", "ArrowUp", "ArrowUp", "ArrowUp", "Enter")
  await expect(message(page)).toContainText("nie można postawić na e5")
  await expect(hints(page)).toHaveCount(0)
  await press(page, "Enter")
  await expect(message(page)).toHaveText(
    "Na e5 nie ma białej bierki. Ruch mają białe"
  )
  await expect(board(page)).toHaveAttribute("data-fen", / w KQkq - 0 1$/)
})

test("picks the promotion piece and comes back to the board", async ({
  page,
}) => {
  await setFen(page, "8/4P1k1/8/8/8/8/8/4K2R w K - 0 1")
  const picker = page.getByRole("dialog", { name: "Wybierz figurę promocji" })
  await cell(page, "e7").focus()
  await press(page, "Enter", "ArrowUp", "Enter")
  await expect(picker.getByRole("button", { name: "Hetman" })).toBeFocused()
  await press(page, "Escape")
  await expect(picker).toHaveCount(0)
  await expect(cell(page, "e8")).toBeFocused()

  await press(page, "ArrowDown", "Enter", "ArrowUp")
  // Held down, Enter opens the picker and does not choose for the player.
  await page.keyboard.down("Enter")
  await page.keyboard.down("Enter")
  await page.keyboard.down("Enter")
  await page.keyboard.up("Enter")
  await expect(picker).toBeVisible()
  await press(page, "Tab", "Tab", "Tab")
  await expect(picker.locator(":focus")).toHaveAccessibleName("Skoczek")
  await press(page, "Enter")
  await expect(piece(page, "e8", "wN")).toBeVisible()
  await expect(cell(page, "e8")).toBeFocused()
})

test("the arrows follow a flipped board and leave the game alone", async ({
  page,
}) => {
  await page.goto("/?sample=1")
  await expect(board(page).locator("[data-piece]").first()).toBeVisible()
  const fen = await board(page).getAttribute("data-fen")
  await page
    .getByRole("button", { name: "Obróć", exact: true })
    .filter({ visible: true })
    .click()
  await cell(page, "e7").focus()
  await press(page, "ArrowUp")
  await expect(cell(page, "e6")).toBeFocused()
  await press(page, "ArrowRight")
  await expect(cell(page, "d6")).toBeFocused()
  // At the edge too.
  for (let step = 0; step < 9; step++) await press(page, "ArrowRight")
  await expect(cell(page, "a6")).toBeFocused()
  await expect(board(page)).toHaveAttribute("data-fen", fen!)

  // Other shortcuts of the game still work here.
  await press(page, "Home")
  await expect(board(page)).toHaveAttribute("data-fen", / w KQkq - 0 1$/)
})

test("a training answers to moves from the keyboard", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("radio", { name: "Ćwiczenie" }).click()
  await page
    .getByRole("button", { name: "Wybierz otwarcie" })
    .filter({ visible: true })
    .click()
  await page.getByRole("combobox").fill("C50")
  await page.getByRole("option").first().click()
  await page
    .getByRole("button", { name: "Zacznij trening" })
    .filter({ visible: true })
    .click()
  await expect(
    page.locator("[data-testid=training-card][data-status=yours]:visible")
  ).toHaveCount(1)
  await cell(page, "e2").focus()
  await press(page, "Enter", "ArrowUp", "ArrowUp", "Enter")
  // The reply is read out as well.
  await expect(message(page)).toHaveText("Czarne: e5")
  await expect(cell(page, "e4")).toBeFocused()
})
