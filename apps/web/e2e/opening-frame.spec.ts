import { expect, test, type Page } from "@playwright/test"

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).filter({ visible: true })
const board = (page: Page) => page.locator("main section").first()
const frame = (page: Page) =>
  page.getByTestId("opening-frame").filter({ visible: true })
const tile = (page: Page, uci: string) =>
  frame(page).locator(`[data-move="${uci}"]`)

async function boardSize(page: Page) {
  return Math.round((await board(page).boundingBox())!.width)
}

async function open(page: Page, path = "/") {
  await page.goto(path)
  await expect(page.locator("[data-piece]").first()).toBeVisible()
}

test.describe("frame with openings", () => {
  // The smallest board with the frame on.
  for (const [width, height, smallest] of [
    [1280, 600, 340],
    [1024, 768, 500],
    [1280, 720, 460],
    [1440, 900, 640],
    [1920, 1080, 800],
  ] as const) {
    test(`goes around the board at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await open(page)
      const before = await board(page).boundingBox()

      await button(page, "Otwarcia").click()
      await expect(tile(page, "e2e4")).toBeVisible()
      await expect(frame(page).getByRole("img")).toHaveAccessibleName(
        /^e4, .*Pozostałe ruchy: 9$/
      )
      expect(await boardSize(page)).toBeGreaterThanOrEqual(smallest)

      // Everything in the board column stays on the screen, with the widest
      // row of controls too.
      await button(page, "Heatmapa").click()
      await button(page, "Więcej opcji").click()
      await page.getByRole("menuitemcheckbox", { name: /Wpisz ruch/ }).click()
      const field = page.getByRole("textbox", { name: "Wpisz ruch" })
      await expect(field).toBeFocused()
      expect((await field.boundingBox())!.width).toBeGreaterThanOrEqual(140)
      const outside = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            "main button, main input, [data-testid=opening-frame]"
          ),
        ]
          .filter((node) => !node.closest("[role=region]"))
          .map((node) => node.getBoundingClientRect())
          .filter(
            (box) =>
              box.width > 0 &&
              (box.left < 0 ||
                box.top < 0 ||
                box.right > window.innerWidth ||
                box.bottom > window.innerHeight)
          )
      )
      expect(outside).toEqual([])

      await button(page, "Otwarcia").click()
      await expect(frame(page)).toHaveCount(0)
      expect(await board(page).boundingBox()).toEqual(before)
    })
  }

  test("follows the board, and leads back to the known lines", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await open(page, "/?sample=1")
    await button(page, "Otwarcia").click()
    await expect(frame(page)).toContainText("Poza znanymi liniami")

    await button(page, "Wróć do znanych linii").focus()
    await page.keyboard.press("Enter")
    // 4... Bg7 was played, but the only known move is 4... c6.
    await expect(tile(page, "c7c6")).toBeVisible()
    await expect(frame(page)).toBeFocused()
    await expect(
      page.locator('[data-testid=move-list]:visible [aria-current="step"]')
    ).toHaveText("Be3")

    await page.keyboard.press("ArrowLeft")
    await expect(tile(page, "c1e3")).toBeVisible()

    // The setting survives a refresh, and turning the board keeps the frame.
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(
              localStorage.getItem("checkmate-vision:session") ?? "null"
            )?.ui.showOpenings
        )
      )
      .toBe(true)
    await page.goto("/")
    await expect(tile(page, "c1e3")).toBeVisible()
    await button(page, "Obróć").click()
    await expect(tile(page, "c1e3")).toBeVisible()
  })

  test("stays out of the downloaded picture", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await open(page)
    await button(page, "Otwarcia").click()
    await expect(tile(page, "e2e4")).toBeVisible()

    const saved = page.waitForEvent("download")
    await button(page, "Więcej opcji").click()
    await page
      .getByRole("menuitem", { name: "Pobierz obraz szachownicy" })
      .click()
    const chunks: Buffer[] = []
    for await (const chunk of await (await saved).createReadStream()) {
      chunks.push(chunk as Buffer)
    }
    const png = Buffer.concat(chunks)
    // The board is square; with the evaluation bar the frame is not.
    expect(png.readUInt32BE(16)).toBe(png.readUInt32BE(20))
    expect(png.readUInt32BE(16) % (await boardSize(page))).toBe(0)
  })

  test("offers a retry when the openings do not download", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    let block = true
    await page.route("**/_next/static/**/*.js*", async (route) => {
      const response = await route.fetch()
      const body = await response.text()
      if (block && body.includes("Najdorf Variation")) return route.abort()
      await route.fulfill({ response, body })
    })
    await open(page)
    await button(page, "Otwarcia").click()
    await expect(frame(page)).toContainText("Nie udało się wczytać otwarć.", {
      timeout: 15_000,
    })

    block = false
    await frame(page).getByRole("button", { name: "Spróbuj ponownie" }).focus()
    await page.keyboard.press("Enter")
    await expect(frame(page)).toBeFocused()
    await expect(tile(page, "e2e4")).toBeVisible()
  })

  test("is not on a phone, even when it was left on", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await open(page)
    await page.setViewportSize({ width: 390, height: 844 })
    const before = await boardSize(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await button(page, "Otwarcia").click()
    await expect(frame(page)).toHaveCount(1)

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(frame(page)).toHaveCount(0)
    await expect(button(page, "Otwarcia")).toHaveCount(0)
    expect(await boardSize(page)).toBe(before)
  })
})
