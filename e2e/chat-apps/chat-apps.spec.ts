import { Frame, Page, expect, test } from "@playwright/test"
import { createHash } from "crypto"
import { readFileSync } from "fs"
import { Options, devPage } from "../../chat-apps/dev/page"

const newest = (id: string): string =>
    JSON.parse(readFileSync(`chat-apps/${id}/meta.json`, "utf8")).versions[0]

/** Opens the newest version of an app on several phones in one chat. */
async function openApp(page: Page, id: string, options: Options = {}) {
    const errors: Array<string> = []
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text())
    })
    const script = readFileSync(`public/chat-apps/${newest(id)}.js`, "utf8")
    const body = devPage(script, options)
    await page.route("http://chat.test/", (route) =>
        route.fulfill({ contentType: "text/html", body }),
    )
    await page.setViewportSize({ width: 1220, height: 640 })
    await page.goto("http://chat.test/")
    const phones = page.frames().slice(1)
    for (const phone of phones) await phone.waitForSelector("button, canvas")
    return { phones, errors }
}

/** Reaches into the page around the phones, which keeps the updates. */
const inChat = (page: Page, steps: string) => page.evaluate(steps)

const press = (phone: Frame, name: string) =>
    phone.getByRole("button", { name, exact: true }).click()

/** Moves the mouse along places on the board. */
async function drag(page: Page, phone: Frame, ...way: Array<[number, number]>) {
    const paper = await phone.locator(".paper").boundingBox()
    if (!paper) throw new Error("There is no board")
    const at = ([x, y]: [number, number]) =>
        [
            paper.x + (x / 1000) * paper.width,
            paper.y + (y / 1200) * paper.height,
        ] as const
    await page.mouse.move(...at(way[0]))
    await page.mouse.down()
    for (const place of way.slice(1))
        await page.mouse.move(...at(place), { steps: 3 })
    await page.mouse.up()
}

/** The finished picture on white: red, green, blue and alpha of each pixel. */
const pictureOf = async (phone: Frame) => {
    const pixels = await phone.evaluate(() => {
        const [drawn] = document.querySelectorAll("canvas")
        const { width, height } = drawn
        const paper = document.createElement("canvas")
        paper.width = width
        paper.height = height
        const context = paper.getContext("2d")
        if (!context) throw new Error("No canvas")
        context.fillStyle = "#fff"
        context.fillRect(0, 0, width, height)
        context.drawImage(drawn, 0, 0)
        const { data } = context.getImageData(0, 0, width, height)
        return btoa(
            Array.from(data, (value) => String.fromCharCode(value)).join(""),
        )
    })
    return Buffer.from(pixels, "base64")
}

/** Edges may differ a little by what was drawn again; a wrong order is far off. */
const isSame = (one: Buffer, other: Buffer) =>
    one.length === other.length &&
    one.every((value, at) => Math.abs(value - other[at]) < 64)

test("chat-apps.json has every app, and the files match", async ({
    request,
}) => {
    const response = await request.get("/chat-apps.json")
    expect(response.ok()).toBe(true)
    const { version, apps } = await response.json()
    expect(version).toBe(1)
    expect(apps.map(({ id }: { id: string }) => id).sort()).toEqual([
        "chess",
        "go",
        "list",
        "marbles",
        "whiteboard",
    ])
    for (const app of apps) {
        const { id, name, about, categoryCode, iconUrl, versions } = app
        expect(name.en).toBeTruthy()
        expect(about.en).toBeTruthy()
        expect(categoryCode).toBe(
            ["list", "whiteboard"].includes(id) ? "productivities" : "games",
        )
        expect((await request.get(iconUrl)).ok()).toBe(true)
        expect(versions.length).toBeGreaterThan(0)
        for (const { sha256, size, format } of versions) {
            const file = await request.get(`/chat-apps/${sha256}.js`)
            const script = await file.body()
            expect(script.length).toBe(size)
            expect(createHash("sha256").update(script).digest("hex")).toBe(
                sha256,
            )
            expect(format).toBe(
                ["list", "whiteboard"].includes(id) ? "script-1" : "script-2",
            )
        }
    }
})

test("three people change one list at the same time", async ({ page }) => {
    const { phones, errors } = await openApp(page, "list")
    // from inside, as the phones of one test share the keyboard's focus
    await Promise.all(
        phones.map((phone, person) =>
            phone.evaluate((person) => {
                const field =
                    document.querySelector<HTMLInputElement>(".add input")
                for (const word of ["Ball", "Bibs", "Water", "Oranges"]) {
                    if (field) field.value = `${word} ${person}`
                    field?.dispatchEvent(
                        new KeyboardEvent("keydown", { key: "Enter" }),
                    )
                }
            }, person),
        ),
    )
    for (const phone of phones)
        await expect(phone.getByRole("listitem")).toHaveCount(12)

    // all three want the same one, tick, rename and delete
    const first = phones.map((phone) =>
        phone.getByRole("listitem").filter({ hasText: "Ball 0" }),
    )
    await Promise.all(first.map((item) => item.getByText("I'll do it").click()))
    await Promise.all([
        first[0].getByRole("checkbox").click(),
        phones[2].getByRole("button", { name: "Bibs 1" }).click(),
    ])
    await phones[2].getByRole("button", { name: "Delete" }).click()
    await phones[1].getByRole("button", { name: "Name this list" }).click()
    await phones[1].getByLabel("Name this list").fill("Sunday")
    await phones[1].getByLabel("Name this list").press("Enter")

    // "You" is somebody else on every phone
    const shown = (phone: Frame) =>
        phone.evaluate(() =>
            Array.from(
                document.querySelectorAll("h1, .count, li"),
                (part) =>
                    `${part.className} ${part.querySelector(".text")?.textContent ?? part.textContent}`,
            ),
        )
    for (const phone of phones) {
        await expect(phone.getByText("1 of 11 done")).toBeVisible()
        await expect(phone.getByText("Sunday")).toBeVisible()
    }
    await expect
        .poll(
            async () =>
                new Set((await Promise.all(phones.map(shown))).map(String))
                    .size,
        )
        .toBe(1)
    await expect(
        phones[0].locator(".mine, .tint0, .tint1, .tint2, .tint3"),
    ).toHaveCount(1)
    const mine = await Promise.all(
        phones.map((phone) => phone.getByText("You", { exact: true }).count()),
    )
    expect(mine.sort()).toEqual([0, 0, 1])
    expect(errors).toEqual([])
})

test("three people draw at the same time and see the same picture", async ({
    page,
}) => {
    test.slow()
    const { phones, errors } = await openApp(page, "whiteboard")
    const [ana, luis, sofia] = phones
    const samePicture = async () => {
        // nothing is on its way any more
        await page.waitForTimeout(2_000)
        const [first, ...others] = await Promise.all(phones.map(pictureOf))
        for (const other of others) expect(isSame(first, other)).toBe(true)
        return first
    }
    const empty = await samePicture()

    await press(ana, "Green")
    await press(ana, "Shapes")
    await press(ana, "Box")
    await press(luis, "Red")
    await press(sofia, "Purple")
    await press(sofia, "Medium line")
    // everything crosses, so the order shows
    await drag(page, ana, [200, 200], [800, 900])
    await drag(page, luis, [100, 300], [900, 350], [100, 400], [900, 450])
    await drag(page, sofia, [150, 250], [500, 950], [850, 250])
    await drag(page, luis, [300, 100], [320, 1100])
    await drag(page, ana, [400, 100], [600, 1000])
    const drawn = await samePicture()
    expect(isSame(drawn, empty)).toBe(false)

    // two people move the same thing, a third one draws on it
    await press(ana, "Move")
    await press(luis, "Move")
    await drag(page, ana, [200, 700], [260, 760])
    await drag(page, luis, [200, 700], [150, 650])
    await drag(page, sofia, [100, 700], [700, 720])
    const moved = await samePicture()
    expect(isSame(moved, drawn)).toBe(false)

    // ana's move isn't the last one, so only luis can undo
    await expect(ana.getByRole("button", { name: "Undo" })).toBeDisabled()
    await press(luis, "Undo")
    expect(isSame(await samePicture(), moved)).toBe(false)
    await press(ana, "Undo")
    await press(sofia, "Undo")
    expect(isSame(await samePicture(), drawn)).toBe(true)

    // an update that arrived late changes everybody's picture
    await inChat(
        page,
        `chat.insert(0, [{ sender: "@ana:chat", payload: { id: "late", ops: [{ type: "add", step: "late", id: "late", shape: { kind: "line", colour: 4, width: 2, points: [0, 0, 1000, 1200] } }] } }])`,
    )
    expect(isSame(await samePicture(), drawn)).toBe(false)
    expect(errors).toEqual([])
})

test("the language changes while the app is open", async ({ page }) => {
    const { phones } = await openApp(page, "list")
    await phones[0].evaluate(() => {
        const { fedi } = (
            window as unknown as { webxdc: { fedi: { language: string } } }
        ).webxdc
        fedi.language = "ar"
    })
    await inChat(page, "chat.insert(0, [])")
    await expect(phones[0].getByPlaceholder("أضِف شيئًا")).toBeVisible()
    await expect(phones[0].locator("html")).toHaveAttribute("dir", "rtl")
    await expect(phones[1].getByPlaceholder("Add something")).toBeVisible()
})

test("what is drawn ends where the finger leaves, without a move before", async ({
    page,
}) => {
    const { phones } = await openApp(page, "whiteboard")
    const [ana] = phones
    const swipe = (from: [number, number], to: [number, number]) =>
        ana.evaluate(
            (places) => {
                const top = document.querySelectorAll("canvas")[1]
                const { left, top: y, width } = top.getBoundingClientRect()
                // there is no real pointer to capture
                top.setPointerCapture = () => undefined
                places.forEach((place, at) =>
                    top.dispatchEvent(
                        new PointerEvent(at ? "pointerup" : "pointerdown", {
                            pointerId: 9,
                            pointerType: "touch",
                            isPrimary: true,
                            clientX: left + (place[0] * width) / 1000,
                            clientY: y + (place[1] * width) / 1000,
                        }),
                    ),
                )
            },
            [from, to],
        )
    await swipe([100, 100], [700, 300])
    await press(ana, "Shapes")
    await press(ana, "Line")
    await swipe([100, 500], [700, 800])
    await press(ana, "Move")
    await swipe([400, 200], [400, 300])

    await page.waitForTimeout(2_500)
    const ops = (await inChat(
        page,
        "chat.log.flatMap(({ payload }) => payload.ops)",
    )) as Array<{ x: number; y: number; shape: { points: Array<number> } }>
    const ends = ops.map(({ x, y, shape }) => shape?.points.slice(-2) ?? [x, y])
    const expected = [
        [700, 300],
        [700, 800],
        [100, 200],
    ]
    expect(ends).toHaveLength(3)
    ends.flat().forEach((value, at) =>
        expect(Math.abs(value - expected.flat()[at])).toBeLessThan(3),
    )
})

test("nothing drawn is lost if the page closes right after it", async ({
    page,
}) => {
    const { phones } = await openApp(page, "whiteboard")
    // more than one update takes
    for (let x = 100; x <= 900; x += 40) {
        await drag(page, phones[0], [x, 100], [x, 300])
        await page.waitForTimeout(200)
    }
    await page.waitForTimeout(50)
    await inChat(page, 'chat.close("@ana:chat")')
    await expect
        .poll(() =>
            inChat(
                page,
                "chat.log.flatMap(({ payload }) => payload.ops).length",
            ),
        )
        .toBe(21)
})

test("text at the edge moves onto the board", async ({ page }) => {
    const { phones } = await openApp(page, "whiteboard")
    const [ana] = phones
    await press(ana, "Text")
    await drag(page, ana, [5, 5])
    await ana.locator("input").fill("See you on Sunday")
    await ana.locator("input").press("Enter")
    await expect.poll(() => inChat(page, "chat.log.length")).toBe(1)
    const [x, y] = (await inChat(
        page,
        "chat.log[0].payload.ops[0].shape.points",
    )) as Array<number>
    expect(x).toBeGreaterThan(50)
    expect(y).toBeGreaterThan(10)
})

test("a tap elsewhere saves the list's name", async ({ page }) => {
    const { phones } = await openApp(page, "list")
    await phones[0].getByRole("button", { name: "Name this list" }).click()
    await phones[0].getByLabel("Name this list").fill("Sunday")
    await phones[0].locator("html").click({ position: { x: 100, y: 400 } })
    await expect(phones[1].getByText("Sunday")).toBeVisible()
})

test("in a messenger without Fedi's extras", async ({ page }) => {
    const { phones, errors } = await openApp(page, "list", { isPlain: true })
    const field = phones[0].getByPlaceholder("Add something")
    await field.fill("Ball")
    await field.press("Enter")
    await phones[1].getByText("I'll do it").click()
    await expect(phones[2].getByText("Luis")).toBeVisible()
    expect(errors).toEqual([])
})

test("a full board can only be looked at", async ({ page }) => {
    const { phones } = await openApp(page, "whiteboard", { limit: 1 })
    await drag(page, phones[0], [100, 100], [500, 500])
    for (const phone of phones) {
        await expect(phone.getByText("This board is full.")).toBeVisible()
        await expect(phone.getByRole("button", { name: "Draw" })).toBeHidden()
    }
})

const square = (phone: Frame, name: string) =>
    phone.getByRole("button", { name: new RegExp(`^${name}\\b`) })

async function playChess(phone: Frame, from: string, to: string) {
    await square(phone, from).click()
    await square(phone, to).click()
}

test("two people play chess while a third one watches", async ({ page }) => {
    const { phones, errors } = await openApp(page, "chess")
    const [ana, luis, sofia] = phones
    const card = page.locator("#summary")
    await expect(ana.getByText("Waiting for")).toBeVisible()
    await press(luis, "Play")
    await expect(card).toHaveText("Ana's turn")
    await expect(ana.getByText("Your turn")).toBeVisible()
    // out of turn, and one who only watches
    await playChess(luis, "e7", "e5")
    await playChess(sofia, "e2", "e4")
    await playChess(ana, "f2", "f3")
    await expect(card).toHaveText("Luis's turn")
    await expect(luis.getByText("Your turn")).toBeVisible()
    await playChess(luis, "e7", "e5")
    // "Your turn" can still be from before their own last move
    await expect(square(ana, "e5")).toHaveAccessibleName("e5, Black, Pawn")
    await expect(ana.getByText("Your turn")).toBeVisible()
    await playChess(ana, "g2", "g4")
    await expect(square(luis, "g4")).toHaveAccessibleName("g4, White, Pawn")
    await expect(luis.getByText("Your turn")).toBeVisible()
    await playChess(luis, "d8", "h4")
    await expect(card).toHaveText("Luis won")
    await expect(luis.getByText("You won. Checkmate.")).toBeVisible()
    await expect(sofia.getByText("Luis won. Checkmate.")).toBeVisible()
    await expect(sofia.getByRole("button", { name: "More" })).toBeHidden()

    await press(ana, "Play again")
    await expect(card).toHaveText("Luis's turn")
    expect(errors).toEqual([])
})

test("a match ends when a player is removed", async ({ page }) => {
    const { phones, errors } = await openApp(page, "chess")
    const [ana, luis, sofia] = phones
    await press(luis, "Play")
    await expect(ana.getByText("Your turn")).toBeVisible()
    await inChat(page, 'chat.remove("@sofia:chat")')
    await playChess(ana, "e2", "e4")
    await expect(luis.getByText("Your turn")).toBeVisible()
    await inChat(page, 'chat.remove("@luis:chat")')
    for (const phone of [ana, sofia]) {
        await expect(phone.getByText("Luis was removed")).toBeVisible()
        await expect(phone.getByRole("button", { name: "More" })).toBeHidden()
    }
    expect(errors).toEqual([])
})

test("go on the board that was chosen", async ({ page }) => {
    const { phones, errors } = await openApp(page, "go")
    const [ana, luis] = phones
    await press(ana, "13 × 13")
    await press(luis, "Play")
    await expect(ana.getByText("Your turn")).toBeVisible()
    for (const phone of phones)
        await expect(
            phone.getByRole("img", { name: "Go board" }),
        ).toHaveAttribute("viewBox", "-1 -1 14 14")
    await ana.getByRole("img", { name: "Go board" }).click()
    await press(ana, "Play here")
    await expect(page.locator("#summary")).toHaveText("Luis's turn")
    await press(luis, "Pass")
    await expect(ana.getByText("Luis passed. Your turn")).toBeVisible()
    expect(errors).toEqual([])
})

test("a marble is flicked", async ({ page }) => {
    const { phones, errors } = await openApp(page, "marbles")
    const [ana, luis] = phones
    await press(luis, "Play")
    await expect(ana.getByText("Pull a marble back")).toBeVisible()
    const ring = await ana.locator("canvas").boundingBox()
    if (!ring) throw new Error("There is no ring")
    const unit = Math.min(ring.width, ring.height) / 1120
    const x = ring.x + ring.width / 2
    const y = ring.y + ring.height / 2 + 200 * unit
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + 250 * unit, { steps: 4 })
    await page.mouse.up()
    await expect(page.locator("#summary")).toHaveText("Luis's turn")
    await expect(luis.getByText("Pull a marble back")).toBeVisible()
    expect(errors).toEqual([])
})

test("a match without Fedi's extras is between the first two", async ({
    page,
}) => {
    const { phones, errors } = await openApp(page, "chess", { isPlain: true })
    const [ana, luis, sofia] = phones
    await press(sofia, "Play")
    await expect(sofia.getByText("Waiting for")).toBeVisible()
    await press(ana, "Play")
    await expect(luis.getByText("Sofia's turn")).toBeVisible()
    await expect(sofia.getByText("Your turn")).toBeVisible()
    await playChess(sofia, "e2", "e4")
    await expect(ana.getByText("Your turn")).toBeVisible()
    expect(errors).toEqual([])
})
