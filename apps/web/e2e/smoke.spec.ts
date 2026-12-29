import { expect, test, type Page } from "@playwright/test"

// The import section starts open while no game is loaded.
async function openImportInputs(page: Page) {
  const setFen = page.getByRole("button", { name: "Ustaw FEN", exact: true })
  if (await setFen.isVisible()) return

  const setFromFen = page.getByRole("button", { name: "Ustaw pozycję z FEN" })
  if (await setFromFen.isVisible()) {
    await setFromFen.click()
    await expect(setFen).toBeVisible()
    return
  }

  const toggle = page.getByRole("button", { name: "Importuj partię" })
  if ((await toggle.getAttribute("aria-expanded")) !== "true") {
    await toggle.click()
  }
  await expect(setFen).toBeVisible()
}

async function setFen(page: Page, fen: string) {
  const fenInput = page.locator("input.font-mono:visible").first()
  await fenInput.fill(fen)
  await page.getByRole("button", { name: "Ustaw FEN", exact: true }).click()
}

async function dragPiece(
  page: Page,
  fromSquare: string,
  toSquare: string,
  piece: string
) {
  const square = page.locator(`[data-square="${fromSquare}"]`)
  const pieceLocator = square.locator(`[data-piece="${piece}"]`)

  await expect
    .poll(async () => {
      const pieceBox = await pieceLocator.boundingBox()
      const squareBox = await square.boundingBox()
      if (!pieceBox || !squareBox || squareBox.width < 8) return false
      const transform = await pieceLocator.evaluate(
        (el) => getComputedStyle(el).transform
      )
      if (transform !== "none") return false
      const cx = pieceBox.x + pieceBox.width / 2
      const cy = pieceBox.y + pieceBox.height / 2
      return (
        cx >= squareBox.x &&
        cx < squareBox.x + squareBox.width &&
        cy >= squareBox.y &&
        cy < squareBox.y + squareBox.height
      )
    })
    .toBe(true)

  const fromBox = (await pieceLocator.boundingBox())!
  const toBox = (await page
    .locator(`[data-square="${toSquare}"]`)
    .boundingBox())!
  const startX = fromBox.x + fromBox.width / 2
  const startY = fromBox.y + fromBox.height / 2
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX, startY - fromBox.height / 3)
  // The piece left on the square fades once the drag has started.
  await expect(pieceLocator).toHaveCSS("opacity", "0.5")
  await page.mouse.move(toBox.x + toBox.width / 2, toBox.y + toBox.height / 2, {
    steps: 10,
  })
  await page.mouse.up()

  await expect
    .poll(() =>
      page.evaluate(() => {
        const marker = document.createElement("button")
        marker.type = "button"
        let saw = false
        marker.addEventListener("click", () => {
          saw = true
        })
        document.body.appendChild(marker)
        marker.dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true })
        )
        marker.remove()
        return saw
      })
    )
    .toBe(true)
}

/** Below 1024 px the move field is opened from the menu. By keyboard only. */
async function openMoveField(page: Page) {
  await page
    .getByRole("button", { name: "Więcej opcji" })
    .filter({ visible: true })
    .focus()
  await page.keyboard.press("Enter")
  const item = page.getByRole("menuitemcheckbox", { name: /Wpisz ruch/ })
  await page.keyboard.press("ArrowDown")
  await expect(item).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("textbox", { name: "Wpisz ruch" })).toBeFocused()
}

test.describe("AI-10 smoke", () => {
  test("loads app and shows core controls", async ({ page }) => {
    await page.goto("/")

    await expect(
      page.getByRole("button", { name: "Analizuj partię" })
    ).toBeVisible()

    await openImportInputs(page)
    await expect(
      page.getByRole("button", { name: "Wczytaj PGN" })
    ).toBeVisible()
  })

  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    test(`keeps the board out of the Tab order at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await page.goto("/")
      const board = page.locator("[data-testid=board-position]")
      const stops = board.locator("[tabindex], [role=button], button")
      await expect(board.locator("[data-piece]")).toHaveCount(32)
      await expect(stops).toHaveCount(0)

      for (let stop = 0; stop < 8; stop++) {
        await page.keyboard.press("Tab")
        await expect(page.locator(":focus")).toHaveAccessibleName(/\S/)
        await expect(board.locator(":focus")).toHaveCount(0)
      }

      // A moved piece is a new element, so it is checked again.
      await dragPiece(page, "e2", "e4", "wP")
      await expect(
        board.locator('[data-square="e4"] [data-piece="wP"]')
      ).toBeVisible()
      await expect(stops).toHaveCount(0)
    })
  }

  test("keeps arrow keys inside the PGN field", async ({ page }) => {
    await page.goto("/")
    await openImportInputs(page)

    const field = page.locator('textarea[placeholder="Wklej PGN..."]:visible')
    const text = "e4 e5 Nf3"
    await field.fill(text)
    const fen = await page
      .locator("[data-testid=board-position]")
      .getAttribute("data-fen")

    await field.press("ArrowLeft")
    await expect
      .poll(() =>
        field.evaluate((el: HTMLTextAreaElement) => el.selectionStart)
      )
      .toBe(text.length - 1)
    await field.press("Home")
    await expect
      .poll(() =>
        field.evaluate((el: HTMLTextAreaElement) => el.selectionStart)
      )
      .toBe(0)
    await field.press("End")
    await expect
      .poll(() =>
        field.evaluate((el: HTMLTextAreaElement) => el.selectionStart)
      )
      .toBe(text.length)

    await expect(page.locator("[data-testid=board-position]")).toHaveAttribute(
      "data-fen",
      fen ?? ""
    )
  })

  test("accepts FEN input and keeps UI interactive", async ({ page }) => {
    await page.goto("/")
    await openImportInputs(page)

    await setFen(
      page,
      "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
    )

    await expect(
      page.getByRole("button", { name: "Ustaw FEN", exact: true })
    ).toBeEnabled()
    await expect(page.getByRole("button", { name: "Obróć" })).toBeVisible()
  })

  test("corrects a FEN from the start card and says so until a move", async ({
    page,
  }) => {
    await page.goto("/")
    await openImportInputs(page)
    await setFen(page, "4k3/8/8/8/8/8/8/3K4 w KQkq e6 0 1")

    // The start card, and the field in it, is gone by now.
    const note = page.getByText("Poprawiono FEN:").filter({ visible: true })
    await expect(note).toHaveCount(1)
    await expect(note).toHaveRole("status")
    const field = page.locator("input.font-mono:visible")
    await expect(field).toHaveValue("4k3/8/8/8/8/8/8/3K4 w - - 0 1")
    await expect(field).toHaveAccessibleDescription(/^Poprawiono FEN:/)
    await expect(field).not.toHaveAttribute("aria-invalid")

    // Castling without a rook used to be a legal move here.
    const move = page.getByLabel("Wpisz ruch").filter({ visible: true })
    await move.fill("O-O")
    await move.press("Enter")
    await expect(move).toHaveValue("O-O")
    await expect(note).toHaveCount(1)
    await move.fill("Kd2")
    await move.press("Enter")
    await expect(move).toHaveValue("")
    await expect(page.getByText("Poprawiono FEN:")).toHaveCount(0)
  })

  test("rejects a FEN where the side not to move is in check", async ({
    page,
  }) => {
    await page.goto("/")
    await openImportInputs(page)

    const whitePawn = page.locator(
      '[data-square="e2"] [data-piece="wP"]:visible'
    )
    await expect(whitePawn).toBeVisible()

    const impossible = "4k3/4R3/8/8/8/8/8/4K3 w - - 0 1"
    await setFen(page, impossible)

    const field = page.locator("input.font-mono:visible").first()
    await expect(field).toHaveAttribute("aria-invalid", "true")
    const describedBy = await field.getAttribute("aria-describedby")
    expect(describedBy).toBeTruthy()
    const alert = page.locator(`[id="${describedBy}"]`)
    await expect(alert).toHaveRole("alert")
    await expect(alert).toHaveText(
      "Ta pozycja jest niemożliwa: król strony, która nie ma ruchu, jest w szachu."
    )
    await expect(field).toHaveValue(impossible)
    await expect(whitePawn).toBeVisible()
    await expect(
      page.locator('[data-square="e7"] [data-piece="wR"]:visible')
    ).toHaveCount(0)

    await setFen(page, "4k3/8/8/8/8/8/8/4K3 w - - 0 1")
    await expect(field).not.toHaveAttribute("aria-invalid")
    await expect(page.locator("p[role=alert]")).toHaveCount(0)
    await expect(whitePawn).toHaveCount(0)
    await expect(
      page.locator('[data-square="e1"] [data-piece="wK"]:visible')
    ).toBeVisible()
  })

  test("loads PGN and enables move navigation", async ({ page }) => {
    await page.goto("/")
    await openImportInputs(page)

    const pgnInput = page.locator(
      'textarea[placeholder="Wklej PGN..."]:visible'
    )
    await pgnInput.fill("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6")

    await page.getByRole("button", { name: "Wczytaj PGN" }).click()
    await expect(
      page.locator("ol:visible button", { hasText: /^e4$/ }).first()
    ).toBeVisible()

    const buttons = page.locator("button:visible")
    await expect(buttons.first()).toBeVisible()
  })
})

test.describe("engine analysis", () => {
  test.setTimeout(60_000)

  test.beforeEach(async ({ page }) => {
    await page.goto("/")
    await page.getByRole("button", { name: "Silnik", exact: true }).click()
    await openImportInputs(page)
  })

  test("rejects a set-up PGN that starts from an impossible position", async ({
    page,
  }) => {
    const field = page.locator('textarea[placeholder="Wklej PGN..."]:visible')
    await field.fill("1. e4 e5")
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()
    const blackReply = page.locator("ol:visible button", { hasText: /^e5$/ })
    await expect(blackReply.first()).toBeVisible()
    const playedPawn = page.locator(
      '[data-square="e4"] [data-piece="wP"]:visible'
    )
    await expect(playedPawn).toBeVisible()
    const score = page.locator("[data-testid=pv-score]:visible").first()
    await expect(score).toBeVisible({ timeout: 30_000 })

    // Loading a game closes the import section.
    await openImportInputs(page)

    // Headers alone, and the same headers plus a move. On main the game with a
    // move loads, and Home then sends the illegal start to Stockfish.
    const headers = [
      '[SetUp "1"]',
      '[FEN "4k3/4R3/8/8/8/8/8/4K3 w - - 0 1"]',
    ].join("\n")
    for (const impossible of [headers, `${headers}\n\n1. Ke2 *`]) {
      await field.fill(impossible)
      await page.getByRole("button", { name: "Wczytaj PGN" }).click()

      await expect(field).toHaveAttribute("aria-invalid", "true")
      const describedBy = await field.getAttribute("aria-describedby")
      expect(describedBy).toBeTruthy()
      const alert = page.locator(`[id="${describedBy}"]`)
      await expect(alert).toHaveRole("alert")
      await expect(alert).toHaveText(
        "Partia zaczyna się od niemożliwej pozycji: król strony, która nie ma ruchu, jest w szachu."
      )

      await expect(blackReply.first()).toBeVisible()
      await expect(playedPawn).toBeVisible()
      await expect(
        page.locator('[data-square="e7"] [data-piece="wR"]:visible')
      ).toHaveCount(0)
      await expect(
        page.getByText("Silnik niespodziewanie przestał działać.")
      ).toHaveCount(0)
      await expect(score).toBeVisible()
    }

    // Home walks back through the game that stayed. The engine keeps scoring it.
    await page.getByRole("heading", { name: "CheckMate Vision" }).click()
    await page.keyboard.press("Home")
    await expect(
      page.locator('[data-square="e2"] [data-piece="wP"]:visible')
    ).toBeVisible()
    await expect(
      page.locator('[data-square="e7"] [data-piece="wR"]:visible')
    ).toHaveCount(0)
    await expect(
      page.getByText("Silnik niespodziewanie przestał działać.")
    ).toHaveCount(0)
    await expect(score).toBeVisible({ timeout: 30_000 })
  })

  test("reports evaluation from white's perspective with black to move", async ({
    page,
  }) => {
    // White is a queen up; black is to move.
    await setFen(page, "4k3/8/8/8/8/8/8/3QK3 b - - 0 1")

    await expect(
      page.locator("[data-testid=pv-score]:visible").first()
    ).toHaveText(/^(\+|M\+)/, {
      timeout: 30_000,
    })
  })

  test("analyses a game while the live engine keeps running", async ({
    page,
  }) => {
    await page
      .locator('textarea[placeholder="Wklej PGN..."]:visible')
      .fill("1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#")
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()
    await page.getByRole("button", { name: "Analizuj partię" }).click()

    // Browsing does not cancel game analysis, and the live engine analyses
    // the browsed position meanwhile.
    await page.keyboard.press("Home")
    await expect(
      page.locator("[data-testid=pv-score]:visible").first()
    ).toBeVisible({ timeout: 30_000 })

    await expect(
      page.locator("span:visible", { hasText: /^Analiza partii zakończona$/ })
    ).toBeVisible({ timeout: 45_000 })
    await expect
      .poll(() =>
        page.evaluate(() => {
          const session = localStorage.getItem("checkmate-vision:session")
          return session
            ? JSON.parse(session).game.history.map(
                (move: { classification: string | null }) => move.classification
              )
            : []
        })
      )
      .toEqual(expect.arrayContaining(["blunder"]))

    // Black's 3...Nf6?? allowed mate: White plays clearly better.
    const accuracy = async (side: string) =>
      Number(
        await page
          .locator(`[data-testid=accuracy-${side}]:visible`)
          .textContent()
      )
    await expect(
      page.locator("[data-testid=game-summary]:visible")
    ).toBeVisible()
    expect(await accuracy("white")).toBeGreaterThan(await accuracy("black"))

    // From the top: accuracy, this move, engine lines.
    await page.keyboard.press("End")
    await page.keyboard.press("ArrowLeft")
    const card = page.locator("[data-testid=move-card]:visible")
    await expect(card.getByRole("heading", { name: "Ten ruch" })).toBeVisible()
    await expect(card.getByTestId("move-sentence")).toHaveText(
      /^Gruby błąd: tracisz \d+% szans na korzystny wynik\. Lepsze było \S+\.$/
    )
    const tops = await Promise.all(
      ["game-summary", "move-card", "engine-position"].map(
        async (id) =>
          (await page.locator(`[data-testid=${id}]:visible`).boundingBox())!.y
      )
    )
    expect(tops).toEqual([...tops].sort((a, b) => a - b))

    // Shift + → jumps from the start to the first error (?!, ? or ??).
    await page.keyboard.press("Home")
    await page.keyboard.press("Shift+ArrowRight")
    await expect(
      page.locator('ol:visible button[aria-current="step"]')
    ).toContainText("?")

    // Practice mode hides the answers, the summary included.
    await page.getByRole("radio", { name: "Ćwiczenie", exact: true }).click()
    await expect(
      page.locator("[data-testid=game-summary]:visible")
    ).toHaveCount(0)
    await expect(card).toHaveCount(0)
  })

  test("keeps analysing after a checkmate position", async ({ page }) => {
    await setFen(
      page,
      "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4"
    )
    await expect(page.getByTestId("eval-label")).toHaveText("#", {
      timeout: 30_000,
    })

    await setFen(page, "4k3/8/8/8/8/8/8/3QK3 w - - 0 1")
    await expect(
      page.locator("[data-testid=pv-score]:visible").first()
    ).toBeVisible({
      timeout: 30_000,
    })
  })

  test("shows the engine error on the bar and recovers on the next position", async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await expect(
      page.locator("[data-testid=pv-score]:visible").first()
    ).toBeVisible({ timeout: 30_000 })

    const stockfish = page
      .workers()
      .find((worker) => worker.url().includes("stockfish"))
    expect(stockfish).toBeTruthy()
    await stockfish!.evaluate(() => {
      setTimeout(() => {
        throw new Error("wasm crash")
      }, 0)
    })

    const crashAlert = page.locator("span:visible", {
      hasText: "Silnik niespodziewanie przestał działać.",
    })
    await expect(crashAlert).toBeVisible({ timeout: 30_000 })
    const bar = page.getByRole("img", {
      name: "Ocena niedostępna: silnik przestał odpowiadać",
    })
    await expect(bar).toBeVisible()
    await expect(bar).toHaveText("!")
    await expect(
      page.locator("button:visible", { hasText: "Spróbuj ponownie" })
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Uruchom ponownie" })
    ).toHaveCount(0)

    await setFen(
      page,
      "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
    )
    await expect(
      page.getByText("Silnik niespodziewanie przestał działać.")
    ).toHaveCount(0)
    await expect(bar).toHaveCount(0)
    await expect(
      page.locator("[data-testid=pv-score]:visible").first()
    ).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId("eval-label")).toBeVisible()
  })

  test("moves the focus to the engine panel after a retry from the keyboard", async ({
    page,
  }) => {
    test.setTimeout(90_000)
    const score = page.locator("[data-testid=pv-score]:visible").first()
    await expect(score).toBeVisible({ timeout: 30_000 })
    const stockfish = page
      .workers()
      .find((worker) => worker.url().includes("stockfish"))
    await stockfish!.evaluate(() => {
      setTimeout(() => {
        throw new Error("wasm crash")
      }, 0)
    })

    const retry = page.locator("button:visible", {
      hasText: "Spróbuj ponownie",
    })
    await retry.focus()
    await page.keyboard.press("Enter")

    await expect(retry).toHaveCount(0, { timeout: 30_000 })
    await expect(
      page.getByRole("group", { name: "Linie silnika" })
    ).toBeFocused()
    await expect(score).toBeVisible({ timeout: 30_000 })
  })

  test("does not keep the previous evaluation after the position changes", async ({
    page,
  }) => {
    await setFen(page, "4k3/8/8/8/8/8/8/3QK3 w - - 0 1")
    const label = page.getByTestId("eval-label")
    await expect(label).toHaveText(/^[1-9]|^M/, { timeout: 30_000 })
    const stale = (await label.textContent()) ?? ""

    await page.evaluate((previous) => {
      const hits: string[] = []
      const read = () => {
        const text =
          document.querySelector("[data-testid=eval-label]")?.textContent ?? ""
        const startPosition =
          document.querySelector('[data-square="e2"] [data-piece="wP"]') !==
            null &&
          document.querySelector('[data-square="d1"] [data-piece="wQ"]') ===
            null
        if (startPosition && text === previous) hits.push(text)
      }
      const observer = new MutationObserver(read)
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
      })
      ;(window as unknown as { __staleEval: string[] }).__staleEval = hits
    }, stale)

    await setFen(
      page,
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
    )
    await expect(
      page.locator('[data-square="e2"] [data-piece="wP"]')
    ).toBeVisible()
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { __staleEval: string[] }).__staleEval
        )
      )
      .toEqual([])
    await expect(label).not.toHaveText(stale, { timeout: 30_000 })
  })

  test("does not flash the calculating fill while stepping through moves", async ({
    page,
  }) => {
    await page
      .locator('textarea[placeholder="Wklej PGN..."]:visible')
      .fill("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6")
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()
    await page.getByRole("heading", { name: "CheckMate Vision" }).click()
    await page.keyboard.press("Home")
    await expect(page.getByTestId("eval-label")).toBeVisible({
      timeout: 30_000,
    })

    await page.evaluate(() => {
      const hits: number[] = []
      let hiddenAt = 0
      let lastNumberPct = ""
      const read = () => {
        const bar = document.querySelector("[data-eval-pct]")
        if (!bar) return
        const pct = bar.getAttribute("data-eval-pct") ?? ""
        const hasNumber = bar.querySelector("[data-testid=eval-label]") !== null
        if (hasNumber) {
          hiddenAt = 0
          lastNumberPct = pct
          return
        }
        if (!lastNumberPct || Math.abs(Number(lastNumberPct) - 50) < 10) return
        if (!hiddenAt) hiddenAt = performance.now()
        if (pct === "50.0" && performance.now() - hiddenAt < 290) {
          hits.push(performance.now() - hiddenAt)
        }
      }
      const observer = new MutationObserver(read)
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
      })
      const tick = () => {
        read()
        ;(window as unknown as { __evalFrame: number }).__evalFrame =
          requestAnimationFrame(tick)
      }
      tick()
      ;(window as unknown as { __calcFillHits: number[] }).__calcFillHits = hits
    })

    for (let step = 0; step < 4; step += 1) {
      await page.keyboard.press("ArrowRight")
      await expect(page.getByTestId("eval-label")).toBeVisible({
        timeout: 30_000,
      })
    }

    expect(
      await page.evaluate(
        () => (window as unknown as { __calcFillHits: number[] }).__calcFillHits
      )
    ).toEqual([])
  })

  test("does not flash two lines after game analysis", async ({ page }) => {
    test.setTimeout(90_000)
    await page
      .locator('textarea[placeholder="Wklej PGN..."]:visible')
      .fill("1. e4 e5 2. Nf3 Nc6")
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()

    const lines = page.locator("[data-testid=pv-line-color]:visible")
    await expect(lines).toHaveCount(3, { timeout: 30_000 })

    await page.evaluate(() => {
      const visible = () =>
        [...document.querySelectorAll("[data-testid=pv-line-color]")].filter(
          (el) => {
            const box = el.getBoundingClientRect()
            return box.width > 0 && box.height > 0
          }
        ).length
      const drops: number[] = []
      let last = visible()
      const observer = new MutationObserver(() => {
        const count = visible()
        if (last >= 3 && count > 0 && count < 3) drops.push(count)
        last = count
      })
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
      })
      ;(window as unknown as { __lineDrops: number[] }).__lineDrops = drops
    })

    await page.getByRole("button", { name: "Analizuj partię" }).click()
    await expect(
      page.locator("span:visible", { hasText: /^Analiza partii zakończona$/ })
    ).toBeVisible({ timeout: 45_000 })

    await page.getByRole("heading", { name: "CheckMate Vision" }).click()
    await page.keyboard.press("Home")
    await expect(lines).toHaveCount(3, { timeout: 30_000 })
    await page.keyboard.press("End")
    await expect(lines).toHaveCount(3, { timeout: 30_000 })

    const drops = await page.evaluate(
      () => (window as unknown as { __lineDrops: number[] }).__lineDrops
    )
    expect(drops).toEqual([])
  })
})

test.describe("game import and moves", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/")
    await openImportInputs(page)
  })

  test("loads a PGN set up from FEN with player headers", async ({ page }) => {
    await page
      .locator('textarea[placeholder="Wklej PGN..."]:visible')
      .fill(
        [
          '[White "Alice"]',
          '[Black "Bob"]',
          '[WhiteElo "2100"]',
          '[Result "1/2-1/2"]',
          '[SetUp "1"]',
          '[FEN "4k3/8/8/8/8/8/4P3/4K3 b - - 0 40"]',
          "",
          "40... Kd7 { [%clk 0:01:30] } 41. e4 { [%clk 0:02:05] } Ke6 1/2-1/2",
        ].join("\n")
      )
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()

    await expect(page.getByText("Alice", { exact: true })).toBeVisible()
    await expect(page.getByText("Bob", { exact: true })).toBeVisible()
    await expect(page.getByText("(2100)")).toBeVisible()
    await expect(page.getByText("2:05")).toBeVisible()

    const moveList = page.locator("ol:visible").first()
    await expect(moveList.locator("li").first()).toHaveText(/^40\.…Kd7$/)
    await expect(moveList.locator("li").nth(1)).toHaveText(/^41\.e4Ke6$/)
    await expect(
      page.locator("p:visible", { hasText: /^1\/2-1\/2$/ })
    ).toBeVisible()
  })

  test("lets the player choose the promotion piece", async ({ page }) => {
    await setFen(page, "8/4P1k1/8/8/8/8/8/4K3 w - - 0 1")
    await dragPiece(page, "e7", "e8", "wP")

    const picker = page.getByRole("dialog", { name: "Wybierz figurę promocji" })
    await expect(picker).toBeVisible()
    await picker.getByRole("button", { name: "Skoczek" }).click()

    await expect(picker).toBeHidden()
    await expect(
      page.locator("ol:visible button", { hasText: "e8=N+" }).first()
    ).toBeVisible()
  })
})

test.describe("evaluation bar without a new score", () => {
  test("holds the fill for 300 ms while the panel says it is calculating", async ({
    page,
  }) => {
    // Scores the first position and stays silent on the next one.
    await page.addInitScript(() => {
      class SilentStockfish {
        onmessage: ((event: { data: string }) => void) | null = null
        onerror = null
        searches = 0
        terminate() {}
        postMessage(command: string) {
          const say = (data: string) =>
            setTimeout(() => this.onmessage?.({ data }), 0)
          if (command === "uci") say("uciok")
          if (command === "isready") say("readyok")
          if (command.startsWith("go") && this.searches++ === 0) {
            say("info depth 20 multipv 1 score cp 900 nodes 1 nps 1 pv d1d2")
            say("bestmove d1d2")
          }
        }
      }
      Object.assign(window, { Worker: SilentStockfish })
    })
    await page.goto("/")
    await openImportInputs(page)
    await setFen(page, "4k3/8/8/8/8/8/8/3QK3 w - - 0 1")
    await page.getByRole("button", { name: "Silnik", exact: true }).click()
    const bar = page.locator("[data-eval-pct]")
    await expect(page.getByTestId("eval-label")).toHaveText("9.0")
    const held = await bar.getAttribute("data-eval-pct")
    expect(Number(held)).toBeGreaterThan(90)

    // Observed in the page, so a slow machine cannot shorten the time.
    await page.evaluate(() => {
      const log: { fen: string; pct: string; at: number }[] = []
      new MutationObserver(() => {
        const fen = document
          .querySelector("[data-testid=board-position]")!
          .getAttribute("data-fen")!
        const pct = document
          .querySelector("[data-eval-pct]")!
          .getAttribute("data-eval-pct")!
        const last = log.at(-1)
        if (last?.fen !== fen || last.pct !== pct) {
          log.push({ fen, pct, at: performance.now() })
        }
      }).observe(document.body, {
        attributes: true,
        attributeFilter: ["data-fen", "data-eval-pct"],
        subtree: true,
      })
      Object.assign(window, { evalLog: log })
    })
    await setFen(page, "4k3/8/8/8/8/8/3Q4/4K3 b - - 1 1")

    await expect(
      page.getByTestId("engine-position").filter({ visible: true })
    ).toContainText("Liczę ocenę…")
    await expect(bar).toHaveAttribute("data-eval-pct", "50.0")
    const log = await page.evaluate(
      () =>
        (window as unknown as { evalLog: { pct: string; at: number }[] })
          .evalLog
    )
    expect(log.map((entry) => entry.pct)).toEqual([held, "50.0"])
    // Timers and the clock are rounded, so allow a few milliseconds.
    expect(log[1]!.at - log[0]!.at).toBeGreaterThan(290)
  })
})

test.describe("language", () => {
  test("switches from the menu by keyboard and keeps the game", async ({
    page,
  }) => {
    await page.goto("/")
    await openImportInputs(page)
    await setFen(page, "4k3/8/8/8/8/8/8/3QK3 w - - 0 1")
    await page
      .getByRole("button", { name: "Więcej opcji" })
      .filter({ visible: true })
      .focus()
    await page.keyboard.press("Enter")
    await expect(
      page.getByRole("menuitemradio", { name: "Polski" })
    ).toHaveAttribute("aria-checked", "true")
    await page.keyboard.press("End")
    await expect(
      page.getByRole("menuitemradio", { name: "English" })
    ).toBeFocused()
    await page.keyboard.press("Enter")

    const more = page
      .getByRole("button", { name: "More options" })
      .filter({ visible: true })
    await expect(more).toBeFocused()
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
    await expect(page.getByTestId("board-position")).toHaveAttribute(
      "data-fen",
      "4k3/8/8/8/8/8/8/3QK3 w - - 0 1"
    )

    await page.reload()
    await expect(more).toBeVisible()
  })
})

test.describe("engine files in the background", () => {
  /** Engine files the page asked for, by extension. */
  function watchEngineFiles(page: Page) {
    const requested: string[] = []
    page.on("request", (request) => {
      const { pathname } = new URL(request.url())
      if (pathname.startsWith("/stockfish/")) {
        requested.push(pathname.split(".").at(-1)!)
      }
    })
    return requested
  }

  test("are downloaded after the page loads, and the engine starts from them", async ({
    page,
  }) => {
    const requested = watchEngineFiles(page)
    let requestedAtLoad: string[] | null = null
    page.on("load", () => {
      requestedAtLoad = [...requested]
    })

    await page.goto("/")
    await expect.poll(() => [...requested].sort()).toEqual(["js", "wasm"])
    await page.waitForLoadState("networkidle")
    expect(requestedAtLoad).toEqual([])
    expect(page.workers()).toHaveLength(0)

    // Without the network, only the cache can feed the worker.
    await page.context().setOffline(true)
    await page.getByRole("button", { name: "Silnik", exact: true }).click()
    await expect(
      page.locator("[data-testid=pv-score]:visible").first()
    ).toBeVisible({ timeout: 30_000 })
  })

  test("wait for the click when the user saves data", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "connection", {
        value: { saveData: true },
      })
    })
    const requested = watchEngineFiles(page)

    await page.goto("/")
    await expect(page.locator("[data-piece]").first()).toBeVisible()
    // Longer than the wait for an idle moment.
    await page.waitForTimeout(6_000)
    expect(requested).toEqual([])

    await page.getByRole("button", { name: "Silnik", exact: true }).click()
    await expect(
      page.locator("[data-testid=pv-score]:visible").first()
    ).toBeVisible({ timeout: 30_000 })
  })
})

test.describe("code loaded on first use", () => {
  type Part = "chart" | "heatmap"
  type Mode = "pass" | "hold" | "block"

  /** Watches the scripts that carry the chart library and the heatmap. */
  async function watchParts(page: Page) {
    const requested = new Set<Part>()
    const control = { mode: "pass" as Mode, release: () => {} }
    await page.route("**/_next/static/**/*.js*", async (route) => {
      const response = await route.fetch()
      const body = await response.text()
      const parts: Part[] = []
      if (body.includes("recharts-surface")) parts.push("chart")
      if (body.includes("board-overlay-heatmap")) parts.push("heatmap")
      parts.forEach((part) => requested.add(part))
      if (parts.length > 0 && control.mode === "block") return route.abort()
      if (parts.length > 0 && control.mode === "hold") {
        await new Promise<void>((resolve) => {
          control.release = resolve
        })
      }
      await route.fulfill({ response, body })
    })
    return { requested, control }
  }

  const button = (page: Page, name: string) =>
    page.getByRole("button", { name, exact: true }).filter({ visible: true })

  for (const width of [1440, 390]) {
    test(`downloads the chart and the heatmap when opened, at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      const { requested, control } = await watchParts(page)
      await page.goto("/")
      await expect(page.locator("[data-piece]").first()).toBeVisible()
      await page.waitForLoadState("networkidle")
      expect([...requested]).toEqual([])

      const board = page.locator("main section").first()
      const before = await board.boundingBox()
      const heatmap = page.locator(".board-overlay-heatmap")
      control.mode = "hold"
      await button(page, "Heatmapa").click()
      await expect.poll(() => [...requested]).toEqual(["heatmap"])
      expect(await board.boundingBox()).toEqual(before)
      control.release()
      await expect(heatmap).toBeVisible()
      expect(await board.boundingBox()).toEqual(before)

      // A phone has the chart in a tab, a wide screen behind a button.
      const phone = width < 1024
      await (
        phone
          ? page.getByRole("tab", { name: "Wykres" })
          : button(page, "Wykres")
      ).click()
      await expect.poll(() => requested.has("chart")).toBe(true)
      const skeleton = page
        .locator(".h-36 [data-slot=skeleton]")
        .filter({ visible: true })
      await expect(skeleton).toBeVisible()
      const frame = page.locator(".h-36").filter({ visible: true })
      // The row opens with a 200 ms animation; measure it at rest.
      await expect
        .poll(() => frame.evaluate((node) => node.parentElement!.clientHeight))
        .toBe(144)
      if (phone) {
        await expect(page.getByTestId("mobile-tab-panel")).toHaveCSS(
          "transform",
          "none"
        )
      }
      const waiting = await frame.boundingBox()
      expect(await board.boundingBox()).toEqual(before)
      control.release()
      await expect(
        page.locator(".recharts-surface").filter({ visible: true })
      ).toBeVisible()
      expect(await frame.boundingBox()).toEqual(waiting)
      expect(await board.boundingBox()).toEqual(before)
    })
  }

  test("opens both again from a saved session", async ({ page }) => {
    await page.goto("/")
    await button(page, "Heatmapa").click()
    await button(page, "Wykres").click()
    const chart = page.locator(".recharts-surface").filter({ visible: true })
    await expect(page.locator(".board-overlay-heatmap")).toBeVisible()
    await expect(chart).toBeVisible()
    await expect
      .poll(() =>
        page.evaluate(() => {
          const raw = localStorage.getItem("checkmate-vision:session")
          const ui = raw ? JSON.parse(raw).ui : null
          return Boolean(ui?.showHeatmap && ui?.showEvalChart)
        })
      )
      .toBe(true)

    await page.reload()

    await expect(page.locator(".board-overlay-heatmap")).toBeVisible()
    await expect(chart).toBeVisible()
  })

  test("keeps the page and offers a retry when a download fails", async ({
    page,
  }) => {
    const { control } = await watchParts(page)
    await page.goto("/")
    await expect(page.locator("[data-piece]").first()).toBeVisible()
    control.mode = "block"
    const alerts = page.locator("main [role=alert]").filter({ visible: true })

    await button(page, "Heatmapa").click()
    await expect(alerts).toContainText("Nie udało się wczytać heatmapy.", {
      timeout: 15_000,
    })
    control.mode = "pass"
    await alerts.getByRole("button", { name: "Spróbuj ponownie" }).focus()
    await page.keyboard.press("Enter")
    await expect(
      page
        .getByRole("group", { name: "Heatmapa", exact: true })
        .filter({ visible: true })
    ).toBeFocused()
    await expect(page.locator(".board-overlay-heatmap")).toBeVisible()
    await expect(alerts).toHaveCount(0)

    control.mode = "block"
    await button(page, "Wykres").click()
    await expect(alerts).toContainText("Nie udało się wczytać wykresu.", {
      timeout: 15_000,
    })
    await expect(page.locator("[data-piece]").first()).toBeVisible()
    control.mode = "pass"
    await alerts.getByRole("button", { name: "Spróbuj ponownie" }).focus()
    await page.keyboard.press("Enter")
    await expect(
      page
        .getByRole("group", { name: "Wykres", exact: true })
        .filter({ visible: true })
    ).toBeFocused()
    await expect(
      page.locator(".recharts-surface").filter({ visible: true })
    ).toBeVisible()
  })
})

test.describe("openings", () => {
  const opening = (page: Page) =>
    page.getByRole("group", { name: "Otwarcie" }).filter({ visible: true })
  const endOfKnown = (page: Page) =>
    page.getByTestId("end-of-known").filter({ visible: true })

  /** Counts the downloads of the openings data, and can refuse them. */
  async function watchOpenings(page: Page) {
    const control = { block: false, requests: 0 }
    await page.route("**/_next/static/**/*.js*", async (route) => {
      const response = await route.fetch()
      const body = await response.text()
      if (body.includes("Najdorf Variation")) {
        control.requests += 1
        if (control.block) return route.abort()
      }
      await route.fulfill({ response, body })
    })
    return control
  }

  for (const width of [1440, 1100, 390]) {
    test(`names the opening of the sample game at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 })
      const control = await watchOpenings(page)
      await page.goto("/")
      await expect(page.locator("[data-piece]").first()).toBeVisible()
      await page.waitForLoadState("networkidle")
      expect(control.requests).toBe(0)

      await page
        .getByRole("button", { name: "Wczytaj przykładową partię" })
        .filter({ visible: true })
        .click()
      if (width < 1024) await page.getByRole("tab", { name: "Ruchy" }).click()

      await expect(opening(page)).toContainText("Obrona Pirca")
      await expect(opening(page)).toContainText("B07")
      await expect(endOfKnown(page)).toHaveText("koniec znanych linii")
      const list = page.getByTestId("move-list").filter({ visible: true })
      const rows = await list.locator("> li").allTextContents()
      const end = rows.indexOf("koniec znanych linii")
      expect(rows.slice(end - 1, end + 2)).toEqual([
        "4.Be3",
        "koniec znanych linii",
        "4.…Bg7",
      ])
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth
        )
      ).toBe(true)
    })
  }

  test("offers a retry when the openings do not download", async ({ page }) => {
    const control = await watchOpenings(page)
    control.block = true
    await page.goto("/?sample=1")

    await expect(opening(page)).toContainText(
      "Nie udało się wczytać nazw otwarć.",
      { timeout: 15_000 }
    )
    await expect(endOfKnown(page)).toHaveCount(0)

    control.block = false
    await opening(page)
      .getByRole("button", { name: "Spróbuj ponownie" })
      .focus()
    await page.keyboard.press("Enter")
    await expect(opening(page)).toBeFocused()
    await expect(opening(page)).toContainText("Obrona Pirca")
    await expect(endOfKnown(page)).toHaveCount(1)
  })
})

test.describe("touch targets", () => {
  /** Visible controls smaller than 44 px, without the board itself. */
  function smallTargets(page: Page) {
    return page.evaluate(() =>
      [
        ...document.querySelectorAll<HTMLElement>(
          "button, input, textarea, a[href], [role=tab], [role=menuitemradio]"
        ),
      ]
        .map((node) => ({ node, box: node.getBoundingClientRect() }))
        .filter(({ box }) => box.width > 0 && box.height > 0)
        // Half a pixel of slack: boxes read mid-layout come out as 43.99994.
        .filter(({ box }) => box.width < 43.5 || box.height < 43.5)
        .map(
          ({ node, box }) =>
            `${node.getAttribute("aria-label") ?? node.textContent} ${box.width}x${box.height}`
        )
    )
  }

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1194, height: 834 },
    { width: 1366, height: 1024 },
  ]) {
    test.describe(`${viewport.width} px`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true })

      test("are at least 44 px in both directions", async ({ page }) => {
        const visible = (name: string) =>
          page.getByRole("button", { name }).filter({ visible: true })
        await page.goto("/")
        await expect(page.locator("[data-piece]").first()).toBeVisible()
        await visible("Ustaw pozycję z FEN").click()
        await expect(
          page.locator("input.font-mono").filter({ visible: true })
        ).toBeVisible()
        expect(await smallTargets(page)).toEqual([])

        await page
          .locator('textarea[placeholder="Wklej PGN..."]:visible')
          .fill("1. e4 e5 2. Nf3 Nc6")
        await visible("Wczytaj PGN").click()
        await visible("Importuj partię").click()
        await expect(
          page.locator("input.font-mono").filter({ visible: true })
        ).toBeVisible()
        expect(await smallTargets(page)).toEqual([])

        // A side line: its short moves are the narrowest buttons.
        if (viewport.width < 1024) await openMoveField(page)
        const field = page.getByLabel("Wpisz ruch").filter({ visible: true })
        for (let step = 0; step < 4; step++) {
          await visible("Poprzedni ruch").click()
        }
        await field.fill("d4")
        await field.press("Enter")
        const moves = page.getByRole("tab", { name: "Ruchy" })
        if (await moves.isVisible()) await moves.click()
        await expect(
          page.getByTestId("variation").filter({ visible: true })
        ).toBeVisible()
        expect(await smallTargets(page)).toEqual([])
      })
    })
  }

  test("every phone tab controls an existing panel", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/")
    for (const name of ["Ruchy", "Wykres", "Analiza"]) {
      const tab = page.getByRole("tab", { name })
      await tab.click()
      await expect(tab).toHaveAttribute("data-state", "active")
      const panels = await page.getByRole("tab").evaluateAll((tabs) =>
        tabs.map((node) => {
          const panel = document.getElementById(
            node.getAttribute("aria-controls")!
          )
          return {
            role: panel?.getAttribute("role"),
            labelled: panel?.getAttribute("aria-labelledby") === node.id,
            shown: panel?.checkVisibility(),
            active: node.getAttribute("aria-selected") === "true",
          }
        })
      )
      expect(panels).toHaveLength(3)
      for (const panel of panels) {
        expect(panel).toMatchObject({
          role: "tabpanel",
          labelled: true,
          shown: panel.active,
        })
      }
    }
  })
})

test.describe("threefold repetition", () => {
  const NOTICE = "Trzykrotne powtórzenie – remis"
  const MOVES = "1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8"

  test("says that a game without a result ended in a draw", async ({
    page,
  }) => {
    await page.goto("/")
    await page
      .locator('textarea[placeholder="Wklej PGN..."]:visible')
      .fill(MOVES)
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()

    const panel = page.getByTestId("engine-position").filter({ visible: true })
    await expect(panel.getByText(NOTICE)).toBeVisible()

    await page.keyboard.press("ArrowLeft")
    await expect(panel.getByText(NOTICE)).toHaveCount(0)
    await page.keyboard.press("End")
    await expect(panel.getByText(NOTICE)).toBeVisible()

    // The engine sees one position, so its lines stay under the notice.
    await page.getByRole("button", { name: "Silnik", exact: true }).click()
    await expect(panel.getByTestId("pv-score").first()).toBeVisible({
      timeout: 30_000,
    })
    await expect(panel.getByText(NOTICE)).toBeVisible()
    await expect(panel.getByText("Brak analizy")).toHaveCount(0)
  })

  test("keeps the result of a game that was won", async ({ page }) => {
    await page.goto("/")
    await page
      .locator('textarea[placeholder="Wklej PGN..."]:visible')
      .fill(`[Result "1-0"]\n\n${MOVES} 1-0`)
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()

    await expect(
      page.getByText("1-0", { exact: true }).filter({ visible: true })
    ).toBeVisible()
    await expect(page.getByText(NOTICE)).toHaveCount(0)
  })
})

test.describe("typed moves", () => {
  // Only the keyboard: Tab to the field, then a move and Enter.
  async function focusMoveField(page: Page) {
    const field = page.locator("input:focus")
    for (let stop = 0; stop < 20; stop++) {
      await page.keyboard.press("Tab")
      if (
        (await field.count()) === 1 &&
        (await page.getByLabel("Wpisz ruch").and(field).count()) === 1
      ) {
        return page.getByLabel("Wpisz ruch").and(field)
      }
    }
    throw new Error("Tab does not reach the move field")
  }

  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    test(`plays a game to mate from the keyboard at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await page.goto("/")
      await expect(page.locator("[data-piece]")).toHaveCount(32)
      // A phone opens the field from the menu, and it takes the focus.
      if (width < 1024) await openMoveField(page)
      const field =
        width < 1024
          ? page.getByRole("textbox", { name: "Wpisz ruch" })
          : await focusMoveField(page)
      await expect(field).toBeFocused()
      expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44)

      const board = page.locator("[data-testid=board-position]")
      // Hetman is the queen in Polish notation.
      for (const move of ["f3", "e5", "g4", "Hh4"]) {
        const before = await board.getAttribute("data-fen")
        await page.keyboard.type(move)
        await page.keyboard.press("Enter")
        await expect(board).not.toHaveAttribute("data-fen", before!)
        await expect(field).toHaveValue("")
        await expect(field).toBeFocused()
      }
      await expect(board).toHaveAttribute(
        "data-fen",
        /^rnb1kbnr\/pppp1ppp\/8\/4p3\/6Pq\/5P2\/PPPPP2P\/RNBQKBNR w /
      )
    })
  }

  test("promotes from the keyboard", async ({ page }) => {
    await page.goto("/")
    await expect(page.locator("[data-piece]")).toHaveCount(32)
    const field = await focusMoveField(page)
    const moves = "h4 g5 hxg5 h6 gxh6 a6 h7 a5".split(" ")
    for (const move of moves) {
      await page.keyboard.type(move)
      await page.keyboard.press("Enter")
      await expect(field).toHaveValue("")
    }

    await page.keyboard.type("hxg8")
    await page.keyboard.press("Enter")
    await expect(
      page.getByText("Dopisz figurę promocji, np. hxg8=H")
    ).toBeVisible()
    await page.keyboard.type("=H")
    await page.keyboard.press("Enter")
    await expect(
      page.locator('[data-square="g8"] [data-piece="wQ"]')
    ).toBeVisible()
  })

  test("keeps a wrong move and the caret keys in the field", async ({
    page,
  }) => {
    await page.goto("/")
    await page
      .locator('textarea[placeholder="Wklej PGN..."]:visible')
      .fill("1. e4 e5 2. Nf3 Nc6")
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()
    const board = page.locator("[data-testid=board-position]")
    await expect(board).toHaveAttribute("data-fen", /2n5.* w /)
    const fen = await board.getAttribute("data-fen")

    const field = page.getByLabel("Wpisz ruch").filter({ visible: true })
    await field.fill("Hh8")
    await field.press("Enter")
    const message = page
      .getByText("Nie można zagrać Hh8 w tej pozycji")
      .filter({ visible: true })
    await expect(message).toHaveAttribute("aria-live", "polite")
    await expect(field).toHaveValue("Hh8")

    // The caret moves, the game does not.
    await field.press("Home")
    await field.press("ArrowRight")
    await page.keyboard.type("1")
    await field.press("End")
    await field.press("ArrowLeft")
    await page.keyboard.type("2")
    await expect(field).toHaveValue("H1h28")
    await expect(message).toHaveCount(0)
    await expect(board).toHaveAttribute("data-fen", fen!)
  })
})

test.describe("mobile layout", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("scrolls to the whole analysis panel without overflowing sideways", async ({
    page,
  }) => {
    await page.goto("/")

    // The board stays within the first screen.
    const board = page.locator("main section").first()
    await expect
      .poll(async () => (await board.boundingBox())?.height ?? 0)
      .toBeGreaterThan(10)
    const boardBox = await board.boundingBox()
    expect(boardBox).not.toBeNull()
    expect(boardBox!.y + boardBox!.height).toBeLessThanOrEqual(844)

    // The panel's last control used to be clipped below the viewport.
    await openImportInputs(page)
    const loadPgn = page.getByRole("button", { name: "Wczytaj PGN" })
    await loadPgn.scrollIntoViewIfNeeded()
    await expect(loadPgn).toBeInViewport()

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test.describe("touch", () => {
    test.use({
      viewport: { width: 390, height: 660 },
      hasTouch: true,
      isMobile: true,
    })

    // scrollIntoViewIfNeeded and window.scrollTo also move a page whose
    // overflow is hidden, so only a real swipe shows that the user can scroll.
    test("scrolls with a finger", async ({ page }) => {
      await page.goto("/")
      const tabs = page.getByRole("tablist")
      await expect(tabs).toBeVisible()
      const box = (await tabs.boundingBox())!
      const x = box.x + box.width / 2
      const y = Math.min(box.y + box.height / 2, 640)

      const client = await page.context().newCDPSession(page)
      await client.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y }],
      })
      for (let step = 1; step <= 15; step++) {
        await client.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x, y: y - step * 20 }],
        })
      }
      await client.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      })

      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThan(100)
    })
  })

  for (const width of [360, 390]) {
    test(`fits every tab on a ${width}px screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto("/")
      await page
        .locator('textarea[placeholder="Wklej PGN..."]:visible')
        .fill("1. e4 e5 2. Nf3 Nc6")
      await page.getByRole("button", { name: "Wczytaj PGN" }).click()

      for (const name of ["Analiza", "Ruchy", "Wykres"]) {
        const tab = page.getByRole("tab", { name })
        await tab.click()
        await expect(tab).toHaveAttribute("data-state", "active")
        await page.evaluate(() => window.scrollTo(0, 0))
        await expect(
          page.locator("h1:visible", { hasText: "CheckMate Vision" })
        ).toBeInViewport({ ratio: 1 })
        expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        // The moves have their own tab, and its name is not repeated there.
        await expect(
          page.locator("[data-testid=move-list]:visible")
        ).toHaveCount(name === "Ruchy" ? 1 : 0)
        await expect(
          page.getByText("Ruchy", { exact: true }).filter({ visible: true })
        ).toHaveCount(1)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        )
        expect(overflow).toBeLessThanOrEqual(0)
      }

      // Navigation is centered, with the toolbar in the row below.
      const first = (await page
        .getByRole("button", { name: "Pierwszy ruch" })
        .boundingBox())!
      const last = (await page
        .getByRole("button", { name: "Ostatni ruch" })
        .boundingBox())!
      const center = (first.x + last.x + last.width) / 2
      expect(Math.abs(center - width / 2)).toBeLessThanOrEqual(1)
      const flip = (await page
        .getByRole("button", { name: "Obróć" })
        .boundingBox())!
      expect(flip.y).toBeGreaterThanOrEqual(first.y + first.height)
    })
  }

  const TEN_MOVES =
    "1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 5. Nf3 Nf6 6. e4 e5 7. d4 d5 8. c4 c5 9. b4 b5 10. a4 a5"

  test("opens the move list on the current move", async ({ page }) => {
    await page.goto("/")
    await page.getByRole("tab", { name: "Ruchy" }).click()
    await expect(
      page.getByText("Wklej PGN w zakładce „Analiza”").filter({ visible: true })
    ).toBeInViewport({ ratio: 1 })
    await page.getByRole("tab", { name: "Analiza" }).click()

    await page
      .locator('textarea[placeholder="Wklej PGN..."]:visible')
      .fill(TEN_MOVES)
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()
    const current = page.locator(
      '[data-testid=move-list]:visible [aria-current="step"]'
    )

    // The last move, then one from the middle of the game.
    await page.getByRole("tab", { name: "Ruchy" }).click()
    await expect(current).toHaveText(/a5/)
    await expect(current).toBeInViewport({ ratio: 1 })

    await page.getByRole("tab", { name: "Analiza" }).click()
    for (let step = 0; step < 6; step++) {
      await page.getByRole("button", { name: "Poprzedni ruch" }).click()
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.getByRole("tab", { name: "Ruchy" }).click()
    await expect(current).toHaveText(/d5/)
    await expect(current).toBeInViewport({ ratio: 1 })
  })

  for (const tab of ["Analiza", "Ruchy"]) {
    test(`keeps the board in view while stepping in "${tab}"`, async ({
      page,
    }) => {
      await page.goto("/")
      await page
        .locator('textarea[placeholder="Wklej PGN..."]:visible')
        .fill(TEN_MOVES)
      await page.getByRole("button", { name: "Wczytaj PGN" }).click()
      await page.getByRole("tab", { name: tab }).click()
      await page.getByRole("button", { name: "Pierwszy ruch" }).click()
      await page.evaluate(() => window.scrollTo(0, 0))

      const next = page.getByRole("button", { name: "Następny ruch" })
      for (let ply = 1; ply <= 20; ply++) await next.click()
      await expect(next).toBeDisabled()

      if (tab === "Ruchy") {
        // The list follows the move, the page stays with the board.
        const list = page.locator("[data-testid=move-list]:visible")
        await expect(list).toHaveAttribute("data-ply", "20")
        await expect
          .poll(() =>
            list.evaluate((element) => {
              const box = element
                .closest("[data-slot=scroll-area-viewport]")!
                .getBoundingClientRect()
              const move = element
                .querySelector('[aria-current="step"]')!
                .getBoundingClientRect()
              return move.top >= box.top - 1 && move.bottom <= box.bottom + 1
            })
          )
          .toBe(true)
      }
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
    })
  }
})

test.describe("wide layout", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("keeps the board size when the evaluation chart opens", async ({
    page,
  }) => {
    await page.goto("/")
    await page
      .locator('textarea[placeholder="Wklej PGN..."]:visible')
      .fill("1. e4 e5 2. Nf3 Nc6")
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()

    // Moves are listed in the game panel left of the board.
    await expect(page.getByText("Partia", { exact: true })).toBeVisible()
    await expect(
      page.locator("ol:visible button", { hasText: /^Nc6$/ })
    ).toHaveCount(1)

    const board = page.locator("main section").first()
    const before = (await board.boundingBox())!.width
    await page.getByRole("button", { name: "Wykres", exact: true }).click()
    await expect(page.locator(".recharts-surface:visible")).toBeVisible()
    expect((await board.boundingBox())!.width).toBe(before)
  })
})

test.describe("session persistence", () => {
  test("keeps the loaded game and the current move after a refresh", async ({
    page,
  }) => {
    const consoleErrors: string[] = []
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text())
    })
    page.on("pageerror", (error) => {
      consoleErrors.push(error.message)
    })

    await page.goto("/")
    await openImportInputs(page)
    await page
      .locator('textarea[placeholder="Wklej PGN..."]:visible')
      .fill("1. e4 e5 2. Nf3 Nc6")
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()
    await expect(
      page.locator("ol:visible button", { hasText: /^Nc6$/ })
    ).toBeVisible()

    // Leave the game one move before the end, so a restored position is
    // distinct from both the start and the final move.
    await page.keyboard.press("ArrowLeft")
    await expect(
      page.locator('ol:visible button[aria-current="step"]')
    ).toHaveText(/Nf3/)

    await expect
      .poll(() =>
        page.evaluate(() => {
          const raw = localStorage.getItem("checkmate-vision:session")
          if (!raw) return null
          const session = JSON.parse(raw)
          const index = session.game.currentMoveIndex
          return session.game.history[index - 1]?.san ?? null
        })
      )
      .toBe("Nf3")

    await page.reload()
    await expect(
      page.locator('ol:visible button[aria-current="step"]')
    ).toHaveText(/Nf3/)
    await expect(
      page.locator("ol:visible button", { hasText: /^e4$/ })
    ).toBeVisible()
    await expect(
      page.locator("ol:visible button", { hasText: /^Nc6$/ })
    ).toBeVisible()

    const errorsBeforeClick = consoleErrors.length
    await page.getByRole("button", { name: "Heatmapa", exact: true }).click()
    await page.locator('[data-square="e4"]').click({
      button: "right",
      modifiers: ["Alt"],
    })
    await expect(page.getByTestId("influence-summary")).toContainText("e4")
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() =>
            requestAnimationFrame(() => resolve(undefined))
          )
        })
    )

    expect(consoleErrors.slice(errorsBeforeClick)).toEqual([])
  })

  test("keeps the game when saved ui is corrupt and drops the bad value", async ({
    page,
  }) => {
    const pageErrors: string[] = []
    page.on("pageerror", (error) => {
      pageErrors.push(error.message)
    })

    const afterE4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
    const session = {
      schemaVersion: 3,
      savedAt: "2026-01-01T00:00:00.000Z",
      game: {
        initialFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        fen: afterE4,
        pgn: "",
        history: [
          {
            san: "e4",
            fen: afterE4,
            scoreBefore: null,
            scoreAfter: null,
            delta: null,
            classification: null,
          },
        ],
        currentMoveIndex: 1,
        turn: "b",
        isGameOver: false,
        meta: {
          white: null,
          black: null,
          whiteElo: null,
          blackElo: null,
          result: null,
        },
        variation: null,
        variationIndex: null,
      },
      ui: {
        showHeatmap: true,
        heatmapMode: "net",
        showInfluenceTrace: true,
        selectedInfluenceSquare: 4,
        showArrows: true,
        guessMode: false,
        boardFlipped: false,
        showEvalChart: false,
        engineEnabled: false,
      },
      engine: { guessRevealed: false },
    }

    await page.addInitScript((raw) => {
      if (sessionStorage.getItem("cmv-corrupt-ui-planted") === "1") return
      localStorage.setItem("checkmate-vision:session", raw)
      sessionStorage.setItem("cmv-corrupt-ui-planted", "1")
    }, JSON.stringify(session))

    await page.goto("/")

    await expect(
      page.locator('[data-square="e4"] [data-piece="wP"]')
    ).toBeVisible()
    await expect(
      page.locator('ol:visible button[aria-current="step"]')
    ).toHaveText(/e4/)

    await expect
      .poll(() =>
        page.evaluate(() => {
          const raw = localStorage.getItem("checkmate-vision:session")
          if (!raw) return null
          const saved = JSON.parse(raw) as {
            ui: { selectedInfluenceSquare: unknown; showHeatmap: unknown }
            game: {
              currentMoveIndex: number
              history: { san: string }[]
            }
          }
          return {
            square: saved.ui.selectedInfluenceSquare,
            heatmap: saved.ui.showHeatmap,
            san: saved.game.history[0]?.san ?? null,
            index: saved.game.currentMoveIndex,
          }
        })
      )
      .toEqual({ square: null, heatmap: true, san: "e4", index: 1 })

    expect(pageErrors).toEqual([])

    await page.reload()

    await expect(
      page.locator('[data-square="e4"] [data-piece="wP"]')
    ).toBeVisible()
    await expect(
      page.locator('ol:visible button[aria-current="step"]')
    ).toHaveText(/e4/)
    expect(pageErrors).toEqual([])

    await page.keyboard.press("ArrowLeft")
    await expect(
      page.locator('ol:visible button[aria-current="step"]')
    ).toHaveCount(0)
    await expect(
      page.locator('[data-square="e2"] [data-piece="wP"]')
    ).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test("analyses a saved game whose moves were damaged", async ({ page }) => {
    test.setTimeout(90_000)
    const move = (san: string) => ({
      san,
      fen: "x",
      scoreBefore: null,
      scoreAfter: null,
      delta: null,
      classification: null,
    })
    const session = {
      schemaVersion: 3,
      savedAt: "2026-01-01T00:00:00.000Z",
      game: {
        initialFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        fen: "x",
        history: ["e2e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7"].map(move),
        currentMoveIndex: 7,
        turn: "b",
        meta: {},
        variation: null,
        variationIndex: null,
      },
      ui: {},
      engine: { guessRevealed: false },
    }
    await page.addInitScript((raw) => {
      localStorage.setItem("checkmate-vision:session", raw)
    }, JSON.stringify(session))
    await page.goto("/")

    const moves = page.locator("ol:visible button")
    await expect(moves).toHaveText(
      ["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"].map(
        (san) => new RegExp(`^${san}`)
      )
    )

    await page.getByRole("button", { name: "Analizuj partię" }).click()
    await expect(
      page.locator("span:visible", { hasText: /^Analiza partii zakończona$/ })
    ).toBeVisible({ timeout: 45_000 })
    await expect
      .poll(() =>
        page.evaluate(() => {
          const raw = localStorage.getItem("checkmate-vision:session")
          const history = raw
            ? (JSON.parse(raw).game.history as {
                scoreAfter: unknown
                classification: unknown
              }[])
            : []
          return history.map(
            ({ scoreAfter, classification }) =>
              scoreAfter !== null && classification !== null
          )
        })
      )
      .toEqual(Array(7).fill(true))
  })

  test("keeps the game when saved game fields are corrupt", async ({
    page,
  }) => {
    const pageErrors: string[] = []
    page.on("pageerror", (error) => {
      pageErrors.push(error.message)
    })

    const afterE4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
    const session = {
      schemaVersion: 3,
      savedAt: "2026-01-01T00:00:00.000Z",
      game: {
        initialFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        fen: afterE4,
        pgn: "",
        history: [
          {
            san: "e4",
            fen: afterE4,
            scoreBefore: null,
            scoreAfter: null,
            delta: null,
            classification: { a: 1 },
          },
        ],
        currentMoveIndex: 1,
        turn: "b",
        isGameOver: false,
        meta: {
          white: {},
          black: 5,
          whiteElo: "x",
          blackElo: [],
          result: 7,
        },
        variation: null,
        variationIndex: null,
      },
      ui: {
        showHeatmap: false,
        heatmapMode: "net",
        showInfluenceTrace: true,
        selectedInfluenceSquare: null,
        showArrows: true,
        guessMode: false,
        boardFlipped: false,
        showEvalChart: false,
        engineEnabled: false,
      },
      engine: { guessRevealed: false },
    }

    await page.addInitScript((raw) => {
      if (sessionStorage.getItem("cmv-corrupt-game-planted") === "1") return
      localStorage.setItem("checkmate-vision:session", raw)
      sessionStorage.setItem("cmv-corrupt-game-planted", "1")
    }, JSON.stringify(session))

    await page.goto("/")

    await expect(
      page.locator('[data-square="e4"] [data-piece="wP"]')
    ).toBeVisible()
    await expect(
      page.locator('ol:visible button[aria-current="step"]')
    ).toHaveText(/e4/)

    const repaired = await page.waitForFunction(() => {
      const raw = localStorage.getItem("checkmate-vision:session")
      if (!raw) return null
      const saved = JSON.parse(raw) as {
        game: {
          history: { san: string; classification: unknown }[]
          meta: { white: unknown; result: unknown }
          currentMoveIndex: number
        }
      }
      const move = saved.game.history[0]
      if (!move || move.classification !== null || move.san !== "e4")
        return null
      if (saved.game.meta.white !== null || saved.game.meta.result !== null) {
        return null
      }
      return raw
    })
    const repairedRaw = await repaired.jsonValue()

    expect(pageErrors).toEqual([])

    await page.reload()

    await expect(
      page.locator('[data-square="e4"] [data-piece="wP"]')
    ).toBeVisible()
    await expect(
      page.locator('ol:visible button[aria-current="step"]')
    ).toHaveText(/e4/)
    expect(pageErrors).toEqual([])

    await expect
      .poll(() =>
        page.evaluate(() => localStorage.getItem("checkmate-vision:session"))
      )
      .not.toBeNull()
    const afterReload = await page.evaluate(() =>
      localStorage.getItem("checkmate-vision:session")
    )
    const stored = JSON.parse(afterReload ?? "null") as {
      game: {
        history: { classification: unknown }[]
        meta: { white: unknown }
      }
    }
    expect(stored.game.history[0]?.classification).toBeNull()
    expect(stored.game.meta.white).toBeNull()
    expect(afterReload).not.toContain('{"a":1}')
    expect(repairedRaw).toContain('"san":"e4"')

    await page.keyboard.press("ArrowLeft")
    await expect(
      page.locator('[data-square="e2"] [data-piece="wP"]')
    ).toBeVisible()
    expect(pageErrors).toEqual([])
  })
})

test.describe("sample game link", () => {
  // The player bar; the start card names the sample without the first name.
  const whitePlayer = "Kasparov, Garry"
  const loadSample = "Wczytaj przykładową partię"

  function trackErrors(page: Page) {
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text())
    })
    return errors
  }

  function savedMoves(page: Page) {
    return page.evaluate(() => {
      const raw = localStorage.getItem("checkmate-vision:session")
      if (!raw) return null
      const session = JSON.parse(raw) as { game: { history: unknown[] } }
      return session.game.history.length
    })
  }

  test("opens the same game as the start card button", async ({ page }) => {
    const errors = trackErrors(page)
    const board = page.getByTestId("board-position")

    await page.goto("/")
    const emptyFen = await board.getAttribute("data-fen")
    await page.getByRole("button", { name: loadSample }).click()
    await expect(board).not.toHaveAttribute("data-fen", emptyFen!)
    const sampleFen = await board.getAttribute("data-fen")

    // Wait for the save before clearing it, so no later one brings it back.
    await expect.poll(() => savedMoves(page)).toBeGreaterThan(0)
    await page.evaluate(() => localStorage.clear())
    await page.goto("/?sample=1")

    await expect(board).toHaveAttribute("data-fen", sampleFen!)
    await expect(page.getByText(whitePlayer)).toBeVisible()
    await expect(page.getByRole("button", { name: loadSample })).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test("stays on the start card without the parameter", async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto("/")

    // The first autosave runs after the session has been restored.
    await expect.poll(() => savedMoves(page)).toBe(0)
    await expect(page.getByRole("button", { name: loadSample })).toBeVisible()
    await expect(page.getByText(whitePlayer)).toHaveCount(0)

    // That save holds no game, so the link still opens the sample.
    await page.goto("/?sample=1")
    await expect(page.getByRole("button", { name: loadSample })).toHaveCount(0)
    await expect.poll(() => savedMoves(page)).toBeGreaterThan(80)
    expect(errors).toEqual([])
  })

  test("does not replace a saved game", async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto("/")
    await page
      .locator('textarea[placeholder="Wklej PGN..."]:visible')
      .fill("1. e4 e5 2. Nf3 Nc6")
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()
    await expect.poll(() => savedMoves(page)).toBe(4)

    await page.goto("/?sample=1")
    await expect(
      page.locator("ol:visible button", { hasText: /^Nc6$/ })
    ).toBeVisible()

    // A new settings value in storage proves that the autosave ran here.
    await page.getByRole("button", { name: "Heatmapa", exact: true }).click()
    await expect
      .poll(() =>
        page.evaluate(() => {
          const raw = localStorage.getItem("checkmate-vision:session")
          return raw ? JSON.parse(raw).ui.showHeatmap : null
        })
      )
      .toBe(true)
    expect(await savedMoves(page)).toBe(4)
    expect(errors).toEqual([])
  })
})

test.describe("variations", () => {
  test("a move mid-game starts a variation and keeps the game", async ({
    page,
  }) => {
    await page.goto("/")
    await page
      .locator('textarea[placeholder="Wklej PGN..."]:visible')
      .fill("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6")
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()

    // Back to the position after 1... e5 and play 2. d4 instead of Nf3.
    await page.keyboard.press("Home")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(
      page.locator('ol:visible button[aria-current="step"]')
    ).toHaveText(/e5/)
    await dragPiece(page, "d2", "d4", "wP")

    const variation = page.locator("[data-testid=variation]:visible")
    await expect(variation).toContainText("d4")
    // The game's own moves are all still there.
    await expect(
      page.locator("ol:visible button", { hasText: /^a6$/ })
    ).toHaveCount(1)

    await variation.getByRole("button", { name: "Wróć do partii" }).click()
    await expect(
      page.locator('ol:visible button[aria-current="step"]')
    ).toHaveText(/e5/)

    await variation.getByRole("button", { name: "Usuń wariant" }).click()
    await expect(variation).toHaveCount(0)
  })

  test("judges your own move in a variation with the engine on", async ({
    page,
  }) => {
    await page.goto("/")
    await page
      .locator('textarea[placeholder="Wklej PGN..."]:visible')
      .fill("1. e4 e5 2. Nf3 Nc6")
    await page.getByRole("button", { name: "Wczytaj PGN" }).click()
    await page.getByRole("button", { name: "Silnik", exact: true }).click()

    // After 1. e4 e5 play 2. Qh5 instead of the game's Nf3.
    await page.keyboard.press("Home")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(
      page.locator("[data-testid=pv-score]:visible").first()
    ).toBeVisible({ timeout: 30_000 })
    await dragPiece(page, "d1", "h5", "wQ")

    const card = page.locator("[data-testid=move-card]:visible")
    await expect(card).toContainText("Qh5", { timeout: 40_000 })
    await expect(card.getByTestId("move-sentence")).toHaveText(
      /(Lepsze było|Silnik wolał|równie dobry jak) \S+/
    )
  })
})
