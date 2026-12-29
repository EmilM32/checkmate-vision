import { expect, test, type Page } from "@playwright/test"

const SESSION_KEY = "checkmate-vision:session"
const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
const SAMPLE_PLIES = 87

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).filter({ visible: true })

const board = (page: Page) => page.getByTestId("board-position")

const moves = (page: Page) => page.locator("ol:visible button")

const engineScore = (page: Page) =>
  page.locator("[data-testid=pv-score]:visible").first()

async function loadPgn(page: Page, pgn: string) {
  await page.locator('textarea[placeholder="Wklej PGN..."]:visible').fill(pgn)
  await button(page, "Wczytaj PGN").click()
}

async function loadSampleGame(page: Page) {
  await button(page, "Wczytaj przykładową partię").click()
  await expect(moves(page)).toHaveCount(SAMPLE_PLIES)
}

test.describe("evaluation bar around a checkmate", () => {
  /** Lowest and highest fill, from the attribute and from the drawn frames. */
  async function watchFill(page: Page) {
    await page.evaluate(() => {
      const range = { min: 100, max: 0, count: 0 }
      ;(window as unknown as { __fill: typeof range }).__fill = range
      const read = () => {
        const bar = document.querySelector<HTMLElement>("[data-eval-pct]")
        if (!bar) return
        const drawn = parseFloat(bar.style.getPropertyValue("--eval-pct"))
        for (const value of [Number(bar.dataset.evalPct), drawn]) {
          if (Number.isNaN(value)) continue
          range.min = Math.min(range.min, value)
          range.max = Math.max(range.max, value)
          range.count++
        }
      }
      new MutationObserver(read).observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["data-eval-pct", "style"],
      })
      const tick = () => {
        read()
        requestAnimationFrame(tick)
      }
      tick()
    })
    return () =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              __fill: { min: number; max: number; count: number }
            }
          ).__fill
      )
  }

  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    for (const [side, pgn] of [
      ["White", "1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#"],
      ["Black", "1. f3 e5 2. g4 Qh4#"],
    ] as const) {
      test(`stays with ${side}, who mated, on the way out and back (motion: ${reducedMotion})`, async ({
        page,
      }) => {
        test.setTimeout(60_000)
        await page.emulateMedia({ reducedMotion })
        await page.goto("/")
        await button(page, "Silnik").click()
        await loadPgn(page, pgn)
        const label = page.getByTestId("eval-label")
        const bar = page.locator("[data-eval-pct]")
        const full = side === "White" ? "99.0" : "1.0"
        await expect(label).toHaveText("#", { timeout: 30_000 })
        await expect(bar).toHaveAttribute("data-eval-pct", full)
        // The fill is animated; start once it has reached the end.
        await expect
          .poll(() =>
            bar.evaluate((node) =>
              parseFloat(
                (node as HTMLElement).style.getPropertyValue("--eval-pct")
              ).toFixed(1)
            )
          )
          .toBe(full)

        const fill = await watchFill(page)
        for (let round = 0; round < 2; round++) {
          await page.keyboard.press("ArrowLeft")
          await expect(label).toHaveText("M1", { timeout: 30_000 })
          await page.keyboard.press("ArrowRight")
          await expect(label).toHaveText("#", { timeout: 30_000 })
        }

        // The middle is allowed: the bar goes there when a score is late.
        const { min, max, count } = await fill()
        expect(count).toBeGreaterThan(5)
        if (side === "White") expect(min).toBeGreaterThanOrEqual(50)
        else expect(max).toBeLessThanOrEqual(50)
      })
    }
  }
})

test("a saved game that cannot be read is reported once", async ({ page }) => {
  await page.addInitScript((key) => {
    if (sessionStorage.getItem("cmv-damaged-planted") === "1") return
    localStorage.setItem(key, '{"schemaVersion":3,"game":{"history":"x"}}')
    sessionStorage.setItem("cmv-damaged-planted", "1")
  }, SESSION_KEY)
  const notice = page.getByText(
    "Nie udało się przywrócić zapisanej partii, bo zapis był uszkodzony. Wczytaj PGN lub FEN ponownie."
  )

  await page.goto("/")
  await expect(notice).toBeVisible()
  await expect(notice).toHaveRole("status")
  await expect(board(page)).toHaveAttribute("data-fen", START_FEN)

  await page.reload()
  await expect(board(page).locator("[data-piece]")).toHaveCount(32)
  await expect(button(page, "Wczytaj przykładową partię")).toBeEnabled()
  await expect(notice).toHaveCount(0)
})

for (const width of [1440, 390]) {
  test(`the start card loads the sample game at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/")
    const card = page
      .getByRole("heading", { name: "Wklej PGN lub FEN" })
      .filter({ visible: true })
    await expect(card).toHaveCount(1)
    await expect(button(page, "Analizuj partię")).toBeDisabled()

    await button(page, "Wczytaj przykładową partię").click()

    await expect(card).toHaveCount(0)
    await expect(page.getByText("Kasparov, Garry")).toBeVisible()
    await expect(page.getByText("Topalov, Veselin")).toBeVisible()
    await expect(button(page, "Analizuj partię")).toBeEnabled()
    if (width < 1024) await page.getByRole("tab", { name: "Ruchy" }).click()
    await expect(moves(page)).toHaveCount(SAMPLE_PLIES)
    await expect(moves(page).last()).toHaveAttribute("aria-current", "step")
  })
}

test("practice hides the analysis until it is revealed", async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto("/")
  await button(page, "Silnik").click()
  await expect(engineScore(page)).toBeVisible({ timeout: 30_000 })
  const modes = page.getByRole("radiogroup", { name: "Tryb" })
  const analysis = modes.getByRole("radio", { name: "Analiza" })
  const practice = modes.getByRole("radio", { name: "Ćwiczenie" })
  const hiddenBar = page.getByRole("img", {
    name: "Ocena ukryta – tryb ćwiczenia",
  })
  const expectHidden = async () => {
    await expect(hiddenBar).toBeVisible()
    await expect(engineScore(page)).toHaveCount(0)
    await expect(button(page, "Odkryj")).toBeVisible()
  }
  const expectShown = async () => {
    await expect(hiddenBar).toHaveCount(0)
    await expect(engineScore(page)).toBeVisible({ timeout: 30_000 })
  }

  await expect(analysis).toBeChecked()
  await expect(button(page, "Odkryj")).toHaveCount(0)

  await practice.click()
  await expect(practice).toBeChecked()
  await expectHidden()

  await button(page, "Odkryj").click()
  await expectShown()
  await button(page, "Ukryj").click()
  await expectHidden()

  // Revealed once, then back through "Analiza": practice starts hidden again.
  await button(page, "Odkryj").click()
  await expectShown()
  await practice.press("ArrowLeft")
  await expect(analysis).toBeFocused()
  await expect(analysis).toBeChecked()
  await expectShown()
  await expect(button(page, "Ukryj")).toHaveCount(0)
  await analysis.press("ArrowRight")
  await expect(practice).toBeFocused()
  await expect(practice).toBeChecked()
  await expectHidden()
})

test("a new analysis from the menu asks before it removes the game", async ({
  page,
}) => {
  await page.goto("/")
  await loadSampleGame(page)
  const more = button(page, "Więcej opcji")
  const dialog = page.getByRole("dialog", { name: "Zacząć nową analizę?" })
  const openDialog = async () => {
    await more.click()
    await page.getByRole("menuitem", { name: "Nowa analiza" }).click()
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole("button", { name: "Anuluj" })).toBeFocused()
  }

  await openDialog()
  await dialog.getByRole("button", { name: "Anuluj" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(more).toBeFocused()
  await expect(moves(page)).toHaveCount(SAMPLE_PLIES)

  await openDialog()
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  await expect(moves(page)).toHaveCount(SAMPLE_PLIES)

  await openDialog()
  await dialog.getByRole("button", { name: "Zacznij od nowa" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(moves(page)).toHaveCount(0)
  await expect(board(page)).toHaveAttribute("data-fen", START_FEN)
  await expect(button(page, "Wczytaj przykładową partię")).toBeVisible()

  await page.reload()
  await expect(button(page, "Wczytaj przykładową partię")).toBeVisible()
  await expect(moves(page)).toHaveCount(0)
})

test("the heatmap is on the board only while it is switched on", async ({
  page,
}) => {
  await page.goto("/")
  const toggle = button(page, "Heatmapa")
  const heatmap = page.locator(".board-overlay-heatmap")
  await expect(toggle).toHaveAttribute("aria-pressed", "false")
  await expect(heatmap).toHaveCount(0)

  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-pressed", "true")
  await expect(heatmap).toBeVisible()
  const drawn = (await heatmap.boundingBox())!
  const squares = (await board(page).boundingBox())!
  expect(Math.abs(drawn.width - squares.width)).toBeLessThan(2)
  expect(Math.abs(drawn.x - squares.x)).toBeLessThan(2)

  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-pressed", "false")
  await expect(heatmap).toHaveCount(0)
})

for (const width of [360, 390, 430]) {
  test(`the toolbar is one row with the heatmap on at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto("/")
    const toggle = button(page, "Heatmapa")
    await toggle.click()

    const tops = await toggle.evaluate((node) =>
      [...node.parentElement!.children]
        .map((child) => child.getBoundingClientRect())
        .filter((box) => box.width > 0)
        .map((box) => Math.round(box.top))
    )
    expect(tops).toHaveLength(5)
    expect(new Set(tops).size).toBe(1)
    await expect(button(page, "Netto")).toHaveCount(0)
  })
}

test.describe("the phone menu", () => {
  test.use({
    viewport: { width: 390, height: 664 },
    hasTouch: true,
    isMobile: true,
  })

  const openMenu = async (page: Page) => {
    // The last menu fades out first.
    await expect(page.getByRole("menu")).toHaveCount(0)
    await button(page, "Więcej opcji").tap()
    await expect(page.getByRole("menu")).toBeVisible()
  }

  test("switches practice, and the header names it", async ({ page }) => {
    await page.goto("/")
    const badge = page.getByTestId("practice-badge")
    const practice = page.getByRole("menuitemcheckbox", {
      name: "Tryb ćwiczenia",
    })
    await expect(
      page.getByRole("radio", { name: "Ćwiczenie" }).filter({ visible: true })
    ).toHaveCount(0)
    await expect(badge).toHaveCount(0)

    await openMenu(page)
    await expect(practice).not.toBeChecked()
    await practice.tap()
    await expect(badge).toHaveText("Ćwiczenie")
    await expect(button(page, "Odkryj")).toBeVisible()

    // Revealed answers are hidden again in the next practice.
    await button(page, "Odkryj").tap()
    await expect(button(page, "Ukryj")).toBeVisible()
    for (const count of [0, 1]) {
      await openMenu(page)
      await practice.tap()
      await expect(badge).toHaveCount(count)
    }
    await expect(button(page, "Odkryj")).toBeVisible()
  })

  test("chooses the heatmap labels while the heatmap is on", async ({
    page,
  }) => {
    await page.goto("/")
    const modes = page.getByRole("group", { name: "Heatmapa" })
    const split = modes.getByRole("menuitemradio", { name: "Osobno, np. 3:1" })
    await openMenu(page)
    await expect(modes).toHaveCount(0)
    await page.keyboard.press("Escape")

    await button(page, "Heatmapa").tap()
    const heatmap = page.locator(".board-overlay-heatmap")
    await expect(heatmap).toContainText("+")
    await openMenu(page)
    await split.tap()
    await expect(heatmap).toContainText(":")
    await expect(heatmap).not.toContainText("+")

    await openMenu(page)
    await expect(split).toBeChecked()
    const menu = (await page.getByRole("menu").boundingBox())!
    expect(menu.y).toBeGreaterThanOrEqual(0)
    expect(menu.y + menu.height).toBeLessThanOrEqual(664)
  })

  test("opens the move field with the focus in it, and closes it", async ({
    page,
  }) => {
    await page.goto("/")
    const field = page.getByRole("textbox", { name: "Wpisz ruch" })
    const item = page.getByRole("menuitemcheckbox", { name: /Wpisz ruch/ })
    await expect(field).toHaveCount(0)

    await openMenu(page)
    await item.tap()
    await expect(field).toBeFocused()
    await page.keyboard.type("Sf3")
    await page.keyboard.press("Enter")
    await expect(
      board(page).locator('[data-square="f3"] [data-piece="wN"]')
    ).toBeVisible()

    await openMenu(page)
    await expect(item).toBeChecked()
    await item.tap()
    await expect(field).toHaveCount(0)
    await expect(button(page, "Więcej opcji")).toBeFocused()
  })
})

test("the move field opens from the menu and moves nothing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/")
  const field = page.getByRole("textbox", { name: "Wpisz ruch" })
  const item = page.getByRole("menuitemcheckbox", { name: /Wpisz ruch/ })
  await expect(board(page).locator("[data-piece]")).toHaveCount(32)
  await expect(field).toHaveCount(0)
  const places = async () => [
    await board(page).boundingBox(),
    await button(page, "Pierwszy ruch").boundingBox(),
    await button(page, "Obróć").boundingBox(),
  ]
  const before = await places()

  await button(page, "Więcej opcji").click()
  await item.click()
  await expect(field).toBeFocused()
  expect(await places()).toEqual(before)

  await button(page, "Więcej opcji").click()
  await item.click()
  await expect(field).toHaveCount(0)
  expect(await places()).toEqual(before)
})

test("below 1024 px the chart is only in its tab", async ({ page }) => {
  const charts = page.locator(".recharts-surface").filter({ visible: true })
  await page.setViewportSize({ width: 1024, height: 844 })
  await page.goto("/")
  await button(page, "Wykres").click()
  await expect(charts).toHaveCount(1)

  // The chart stays switched on when the window gets narrower.
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(charts).toHaveCount(0)
  await expect(button(page, "Wykres")).toHaveCount(0)
  await expect(button(page, "Strzałki")).toBeVisible()

  await page.getByRole("tab", { name: "Wykres" }).click()
  await expect(charts).toHaveCount(1)
})

test("the menu saves a picture of the board", async ({ page }) => {
  await page.goto("/")
  await expect(board(page).locator("[data-piece]")).toHaveCount(32)
  const size = (await board(page).boundingBox())!

  const saved = page.waitForEvent("download")
  await expect(button(page, "Pobierz obraz szachownicy")).toHaveCount(0)
  await button(page, "Więcej opcji").click()
  await page
    .getByRole("menuitem", { name: "Pobierz obraz szachownicy" })
    .click()
  const download = await saved
  expect(download.suggestedFilename()).toMatch(/^checkmate-board-\d+\.png$/)

  const chunks: Buffer[] = []
  for await (const chunk of await download.createReadStream()) {
    chunks.push(chunk as Buffer)
  }
  const file = Buffer.concat(chunks)
  expect(file.subarray(1, 4).toString("latin1")).toBe("PNG")

  // A blank picture is a valid file too, so look at its pixels.
  const picture = await page.evaluate(async (base64) => {
    const image = new Image()
    image.src = `data:image/png;base64,${base64}`
    await image.decode()
    const canvas = document.createElement("canvas")
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext("2d")!
    context.drawImage(image, 0, 0)
    // The corners of a8 and b8, and a line across a8 (a rook) and a5 (empty).
    const cell = image.width / 8
    const pixel = (x: number, y: number) =>
      context.getImageData(Math.round(x), Math.round(y), 1, 1).data.join()
    const colorsAcross = (row: number) => {
      const colors = new Set<string>()
      for (let x = 2; x < cell - 2; x += 2) {
        colors.add(pixel(x, cell * (row + 0.5)))
      }
      return colors.size
    }
    return {
      width: image.width,
      light: pixel(cell * 0.9, cell * 0.1),
      dark: pixel(cell * 1.9, cell * 0.1),
      rook: colorsAcross(0),
      empty: colorsAcross(3),
    }
  }, file.toString("base64"))
  expect(Math.abs(picture.width - size.width * 2)).toBeLessThan(4)
  expect(picture.light).not.toBe(picture.dark)
  expect(picture.empty).toBe(1)
  expect(picture.rook).toBeGreaterThan(1)
})

test("help links to the licences and source of the app and the engine", async ({
  page,
}) => {
  await page.goto("/")
  await button(page, "Pomoc: narzędzia i heatmapa").click()
  const help = page.getByRole("dialog", { name: "Pomoc: narzędzia i heatmapa" })
  const href = (name: string) =>
    help.getByRole("link", { name }).getAttribute("href")

  await expect(help.getByText(/^Stockfish \d+\.\d+\.\d+$/)).toBeVisible()
  const version = (await help
    .getByText(/^Stockfish \d/)
    .textContent())!.replace("Stockfish ", "")
  expect(await href("Kod źródłowy tej wersji")).toBe(
    `https://github.com/nmrugg/stockfish.js/tree/v${version}`
  )
  expect(await href("Licencja aplikacji")).toMatch(/\/LICENSE$/)
  expect(await href("Kod źródłowy aplikacji")).toMatch(/\/checkmate-vision$/)

  const license = await page.request.get((await href("Licencja Stockfisha"))!)
  expect(license.ok()).toBe(true)
  expect(await license.text()).toContain("GNU GENERAL PUBLIC LICENSE")
})

for (const [locale, title, ogLocale] of [
  ["pl-PL", "CheckMate Vision – analiza partii szachowych", "pl_PL"],
  ["en-US", "CheckMate Vision – chess game analysis", "en_US"],
] as const) {
  test.describe(`page for search engines and shared links, ${locale}`, () => {
    test.use({ locale })

    test("has a title, a public address and a picture", async ({ page }) => {
      await page.goto("/")
      const meta = (name: string) =>
        page
          .locator(`meta[property="${name}"], meta[name="${name}"]`)
          .getAttribute("content")

      await expect(page).toHaveTitle(title)
      expect(await meta("og:title")).toBe(title)
      expect(await meta("og:locale")).toBe(ogLocale)
      expect(await meta("og:description")).toBe(await meta("description"))
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        "https://checkmate-vision.vercel.app"
      )
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0)

      const image = new URL((await meta("og:image"))!)
      expect(image.origin).toBe("https://checkmate-vision.vercel.app")
      // The same file on the tested server.
      const picture = await page.request.get(image.pathname + image.search)
      expect(picture.ok()).toBe(true)
      expect(picture.headers()["content-type"]).toBe("image/png")
    })
  })
}

for (const width of [390, 1100, 1440]) {
  test(`copies the position and the game at ${width} px`, async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await page.setViewportSize({ width, height: 844 })
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
    await page.goto("/")
    await expect(button(page, "Kopiuj FEN")).toHaveCount(0)

    await button(page, "Wczytaj przykładową partię").click()
    await button(page, "Pierwszy ruch").click()
    if (width < 1024) await page.getByRole("tab", { name: "Ruchy" }).click()

    // The position on the board, not the end of the game.
    await button(page, "Kopiuj FEN").click()
    await expect(
      page.getByText("Skopiowano", { exact: true }).filter({ visible: true })
    ).toHaveCount(1)
    expect(await clipboard()).toBe(START_FEN)

    await button(page, "Kopiuj PGN").click()
    await expect.poll(clipboard).toContain('[Event "Hoogovens"]')
    const pgn = await clipboard()
    expect(pgn).toContain("44. Qa7 1-0")

    // The copied game loads back.
    if (width < 1024) await page.getByRole("tab", { name: "Analiza" }).click()
    await button(page, "Importuj partię").click()
    await loadPgn(page, pgn)
    if (width < 1024) await page.getByRole("tab", { name: "Ruchy" }).click()
    await expect(moves(page)).toHaveCount(SAMPLE_PLIES)
    await expect(moves(page).last()).toHaveAttribute("aria-current", "step")
  })
}
