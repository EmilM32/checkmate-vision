import { expect, test, type Page } from "@playwright/test"

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).filter({ visible: true })
const board = (page: Page) => page.locator("main section").first()
const frame = (page: Page) =>
  page.getByTestId("opening-frame").filter({ visible: true })
const tile = (page: Page, uci: string) =>
  frame(page).locator(`[data-move="${uci}"]`)

// The middle of a tile that goes around a corner is on the board.
const label = (page: Page, uci: string) => tile(page, uci).locator("text")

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
      await expect(tile(page, "e2e4")).toHaveAccessibleName(/^e4, Debiut/)
      await expect(tile(page, "rest")).toHaveAccessibleName(
        "Pozostałe ruchy: 9"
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

  const session = (page: Page) =>
    page.evaluate(() => localStorage.getItem("checkmate-vision:session"))
  const moves = (page: Page) => page.locator("[data-testid=move-list]:visible")

  test("previews and plays moves with the mouse", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await open(page, "/?sample=1")
    await button(page, "Otwarcia").click()
    await button(page, "Wróć do znanych linii").click()
    await page.keyboard.press("Home")
    await expect(tile(page, "e2e4")).toBeVisible()
    await page.waitForTimeout(700) // The session is saved after a delay.

    // Every preview stays inside the frame.
    const saved = await session(page)
    const preview = page.getByTestId("opening-preview")
    const box = (await frame(page).boundingBox())!
    const count = await frame(page).locator("[data-move]").count()
    for (let index = 0; index < count; index++) {
      await frame(page).locator("[data-move] text").nth(index).hover()
      await expect(preview).toBeVisible()
      const shown = (await preview.boundingBox())!
      expect(shown.x).toBeGreaterThanOrEqual(box.x)
      expect(shown.y).toBeGreaterThanOrEqual(box.y)
      expect(shown.x + shown.width).toBeLessThanOrEqual(box.x + box.width)
      expect(shown.y + shown.height).toBeLessThanOrEqual(box.y + box.height)
    }
    await page.waitForTimeout(700)
    expect(await session(page)).toBe(saved)

    // A more popular move has a longer tile.
    await label(page, "e2e4").hover()
    await expect(preview).toContainText(/\d+% partii/)
    await expect(preview).toContainText(/Wygrane białych \d+%, remisy \d+%/)
    const outline = (uci: string) =>
      tile(page, uci)
        .locator("path")
        .evaluate((path: SVGPathElement) => path.getTotalLength())
    expect(await outline("e2e4")).toBeGreaterThan(await outline("d2d4"))
    expect(await outline("d2d4")).toBeGreaterThan(await outline("c2c4"))

    // Two moves of a variation, then another one in its place.
    await label(page, "d2d4").click()
    await label(page, "g8f6").click()
    await expect(moves(page)).toContainText("Nf6")
    // The arrows still step through the game after a click.
    await expect(page.locator(":focus")).toHaveCount(0)
    await page.keyboard.press("ArrowLeft")
    await page.keyboard.press("ArrowLeft")
    await expect(tile(page, "e2e4")).toBeVisible()
    await label(page, "c2c4").click()
    await expect(moves(page)).toContainText("c4")
    await expect(moves(page)).toContainText("Bh6")
    await expect(page.getByText("Zastąpiono wariant")).toBeVisible()
    const position = await board(page).boundingBox()

    await button(page, "Cofnij").click()
    await expect(button(page, "Cofnij")).toHaveCount(0)
    await expect(moves(page)).toContainText("Nf6")
    await expect(tile(page, "e2e4")).toBeVisible()
    expect(await board(page).boundingBox()).toEqual(position)
  })

  test("goes through an opening with the keyboard alone", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await open(page)
    await button(page, "Otwarcia").focus()
    await page.keyboard.press("Enter")
    await expect(tile(page, "e2e4")).toBeVisible()

    // One stop for Tab between the frame and what follows it.
    for (let presses = 0; presses < 30; presses++) {
      await page.keyboard.press("Shift+Tab")
      if (
        await tile(page, "e2e4").evaluate((n) => n === document.activeElement)
      )
        break
    }
    await expect(tile(page, "e2e4")).toBeFocused()
    await page.keyboard.press("Enter")
    for (const uci of ["c7c5", "g1f3", "d7d6"]) {
      await expect(tile(page, uci)).toBeVisible()
      for (let presses = 0; presses < 12; presses++) {
        if (await tile(page, uci).evaluate((n) => n === document.activeElement))
          break
        await page.keyboard.press("ArrowRight")
      }
      await expect(tile(page, uci)).toBeFocused()
      await page.keyboard.press("Enter")
    }

    await expect(moves(page)).toContainText("d6")
    // The arrows moved between the tiles and not through the game.
    await expect(moves(page).locator('[aria-current="step"]')).toHaveText("d6")
    await expect(tile(page, "d2d4")).toBeVisible()
    await expect(frame(page).locator(":focus")).toHaveAttribute(
      "data-move",
      /^[a-h][1-8][a-h][1-8]$/
    )
    await page.keyboard.press("Shift+Tab")
    await expect(frame(page).locator(":focus")).toHaveCount(0)
  })

  // Has fixed answers, so the marks do not depend on the real engine.
  const fakeEngine = (page: Page, lines: Record<string, string[]>) =>
    page.addInitScript((answers) => {
      class FakeStockfish {
        onmessage: ((event: { data: string }) => void) | null = null
        onerror = null
        fen = ""
        terminate() {}
        postMessage(command: string) {
          const say = (data: string) =>
            setTimeout(() => this.onmessage?.({ data }), 0)
          if (command === "uci") say("uciok")
          if (command === "isready") say("readyok")
          if (command.startsWith("position fen ")) {
            this.fen = command.slice("position fen ".length).split(" ")[0]!
          }
          if (!command.startsWith("go")) return
          const moves = answers[this.fen] ?? []
          moves.forEach((move, index) =>
            say(
              `info depth 20 multipv ${index + 1} score cp ${30 - index} nodes 1 nps 1 pv ${move}`
            )
          )
          if (moves[0]) say(`bestmove ${moves[0]}`)
        }
      }
      Object.assign(window, { Worker: FakeStockfish })
    }, lines)

  test("shows the moves of the engine and of the game", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await fakeEngine(page, {
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR": ["d2d4", "e2e4", "g1f3"],
      "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR": ["c7c5", "e7e5", "b7b5"],
    })
    await open(page, "/?sample=1")
    await button(page, "Otwarcia").click()
    await button(page, "Pierwszy ruch").click()
    await expect(tile(page, "e2e4")).toHaveAttribute("data-played", "true")
    await button(page, "Silnik").click()

    await expect(tile(page, "d2d4")).toHaveAttribute("data-engine", "1")
    await expect(tile(page, "e2e4")).toHaveAccessibleName(
      /^e4, Debiut piona królewskiego, Ruch nr 2 silnika, Następny ruch w partii, \d+% partii, Wygrane białych \d+%/
    )
    await expect(tile(page, "g1f3")).toHaveAttribute("data-engine", "3")

    // The move of the engine that no known line has is on the frame as well.
    await label(page, "e2e4").first().click()
    await expect(tile(page, "c7c5")).toHaveAttribute("data-engine", "1")
    await expect(tile(page, "engine")).toHaveAccessibleName(
      "b5, Poza znanymi liniami, Ruch nr 3 silnika"
    )

    // Practice covers all of it until the reveal.
    await page.getByRole("radio", { name: "Ćwiczenie" }).click()
    await expect(frame(page)).toContainText("Kontynuacje zakryte do odkrycia")
    await expect(frame(page).locator("[data-move]")).toHaveCount(0)
    await button(page, "Odkryj").click()
    await expect(tile(page, "c7c5")).toHaveAttribute("data-engine", "1")

    // The next position is a new question.
    await label(page, "engine").first().click()
    await expect(frame(page)).toContainText("Kontynuacje zakryte do odkrycia")
    await page.getByRole("radio", { name: "Analiza" }).click()
    await expect(frame(page)).toContainText("Poza znanymi liniami")
  })
})
