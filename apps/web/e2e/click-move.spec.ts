import { readFile } from "node:fs/promises"

import { expect, test, type Page } from "@playwright/test"

const board = (page: Page) => page.getByTestId("board-position")
const hints = (page: Page) => page.getByTestId("move-hints")
const square = (page: Page, name: string) =>
  board(page).locator(`[data-square="${name}"]`)
const piece = (page: Page, on: string, code: string) =>
  square(page, on).locator(`[data-piece="${code}"]`)
const moves = (page: Page) => page.locator("ol:visible button")

async function openBoard(page: Page) {
  await page.goto("/")
  await expect(piece(page, "e2", "wP")).toBeVisible()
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

/** Hinted squares, captures with an x, in alphabetical order. */
const hinted = (page: Page) =>
  hints(page)
    .locator("[data-target], [data-capture]")
    .evaluateAll((nodes) =>
      nodes
        .map((node) => {
          const { target, capture } = (node as SVGElement).dataset
          return target ?? `x${capture}`
        })
        .sort()
    )

for (const input of ["mouse", "touch"] as const) {
  test.describe(`moves by ${input}`, () => {
    test.use(
      input === "touch"
        ? { viewport: { width: 390, height: 844 }, hasTouch: true }
        : { viewport: { width: 1440, height: 900 } }
    )

    const press = (page: Page, name: string) =>
      input === "touch" ? square(page, name).tap() : square(page, name).click()

    /** Presses with a slight move, which the board takes for a drag. */
    async function pressShakily(page: Page, name: string) {
      await square(page, name).scrollIntoViewIfNeeded()
      const box = (await square(page, name).boundingBox())!
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      if (input === "mouse") {
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x + 4, y + 3, { steps: 3 })
        await page.mouse.up()
        return
      }
      const cdp = await page.context().newCDPSession(page)
      const send = (type: "touchStart" | "touchMove" | "touchEnd", d = 0) =>
        cdp.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: type === "touchEnd" ? [] : [{ x: x + d, y: y + d }],
        })
      await send("touchStart")
      await send("touchMove", 2)
      await send("touchMove", 4)
      await send("touchEnd")
      await cdp.detach()
    }

    test("a piece and then a square play a move", async ({ page }) => {
      await openBoard(page)
      await press(page, "e2")
      await expect(hints(page)).toHaveAttribute("data-selected", "e2")
      expect(await hinted(page)).toEqual(["e3", "e4"])

      await press(page, "e4")
      await expect(piece(page, "e4", "wP")).toBeVisible()
      await expect(hints(page)).toHaveCount(0)

      // Black's turn: white pieces cannot be picked up.
      await press(page, "g1")
      await expect(hints(page)).toHaveCount(0)
      await press(page, "d7")
      await press(page, "d5")
      await expect(piece(page, "d5", "bP")).toBeVisible()

      await press(page, "e4")
      expect(await hinted(page)).toEqual(["e5", "xd5"])
      await press(page, "d5")
      await expect(piece(page, "d5", "wP")).toBeVisible()
    })

    test("a slight move of the pointer still counts as a press", async ({
      page,
    }) => {
      await setFen(page, "4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1")
      // The pieces slide to a new position first.
      await expect(piece(page, "e4", "wP")).toBeVisible()
      await pressShakily(page, "e4")
      await expect(hints(page)).toHaveAttribute("data-selected", "e4")
      // On the enemy piece too, where it takes.
      await pressShakily(page, "d5")
      await expect(piece(page, "d5", "wP")).toBeVisible()
      await expect(hints(page)).toHaveCount(0)
    })

    test("the choice can be changed and dropped", async ({ page }) => {
      await openBoard(page)
      await press(page, "e2")
      await press(page, "g1")
      await expect(hints(page)).toHaveAttribute("data-selected", "g1")
      expect(await hinted(page)).toEqual(["f3", "h3"])

      await press(page, "g1")
      await expect(hints(page)).toHaveCount(0)

      await press(page, "g1")
      await press(page, "g5")
      await expect(hints(page)).toHaveCount(0)

      await press(page, "g1")
      await expect(hints(page)).toHaveCount(1)
      await page.keyboard.press("Escape")
      await expect(hints(page)).toHaveCount(0)
      await expect(board(page)).toHaveAttribute("data-fen", / w KQkq - 0 1$/)
    })

    test("castling and promotion", async ({ page }) => {
      await setFen(page, "8/4P1k1/8/8/8/8/8/4K2R w K - 0 1")
      await press(page, "e1")
      expect(await hinted(page)).toContain("g1")
      await press(page, "g1")
      await expect(piece(page, "f1", "wR")).toBeVisible()

      await press(page, "g7")
      await press(page, "h7")
      await expect(piece(page, "h7", "bK")).toBeVisible()

      await press(page, "e7")
      await press(page, "e8")
      const picker = page.getByRole("dialog", {
        name: "Wybierz figurę promocji",
      })
      // The press that opened it neither picks a piece nor closes it.
      await page.waitForTimeout(400)
      await expect(picker).toBeVisible()
      await expect(hints(page)).toHaveCount(0)
      const knight = picker.getByRole("button", { name: "Skoczek" })
      await (input === "touch" ? knight.tap() : knight.click())
      await expect(piece(page, "e8", "wN")).toBeVisible()
    })
  })
}

test("the choice goes away with its position, and a move there opens a variation", async ({
  page,
}) => {
  await page.goto("/")
  await page
    .locator('textarea[placeholder="Wklej PGN..."]:visible')
    .fill("1. e4 e5 2. Nf3 Nc6")
  await page.getByRole("button", { name: "Wczytaj PGN" }).click()
  await expect(moves(page)).toHaveCount(4)

  const shows = (placement: string) =>
    expect(board(page)).toHaveAttribute(
      "data-fen",
      new RegExp(`^${placement} `)
    )
  await page.keyboard.press("Home")
  await shows("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR")
  await square(page, "d2").click()
  await expect(hints(page)).toHaveCount(1)
  await page.keyboard.press("ArrowRight")
  await expect(hints(page)).toHaveCount(0)

  await page.keyboard.press("ArrowRight")
  await shows("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR")
  await square(page, "d2").click()
  await square(page, "d4").click()
  await expect(page.locator("[data-testid=variation]:visible")).toContainText(
    "d4"
  )
})

test("a drag and a right click leave no piece picked up", async ({ page }) => {
  await openBoard(page)
  await square(page, "g1").click({ button: "right" })
  await expect(hints(page)).toHaveCount(0)

  await square(page, "g1").click()
  await expect(hints(page)).toHaveCount(1)
  await square(page, "e2").hover()
  await page.mouse.down()
  await square(page, "e3").hover()
  // The piece left on the square fades once the drag has started.
  await expect(piece(page, "e2", "wP")).toHaveCSS("opacity", "0.5")
  await square(page, "e4").hover()
  await page.mouse.up()
  await expect(piece(page, "e4", "wP")).toBeVisible()
  await expect(hints(page)).toHaveCount(0)
})

test("the exported picture leaves the picked-up piece out", async ({
  page,
}) => {
  await openBoard(page)
  const exportPicture = async () => {
    const download = page.waitForEvent("download")
    // The last menu fades out first.
    await expect(page.getByRole("menu")).toHaveCount(0)
    await page
      .getByRole("button", { name: "Więcej opcji" })
      .filter({ visible: true })
      .click()
    await page
      .getByRole("menuitem", { name: "Pobierz obraz szachownicy" })
      .click()
    const path = await (await download).path()
    return readFile(path)
  }
  const plain = await exportPicture()
  await square(page, "g1").click()
  await expect(hints(page)).toHaveCount(1)
  const picked = await exportPicture()
  expect(picked.equals(plain)).toBe(true)
})
