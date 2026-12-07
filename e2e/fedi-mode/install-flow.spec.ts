import { expect, injectFediMock, test } from "../fixtures/base"
import { getInstallCalls } from "../helpers/fedi-mock"

test.describe("Fedi Mode - Install Flow", () => {
    test("click Add on card changes to Added", async ({
        page,
        catalogPage,
    }) => {
        await injectFediMock(page)
        await page.goto("/", { waitUntil: "domcontentloaded" })
        await catalogPage.waitForCatalogReady()

        const tapnobCard = catalogPage.getMiniAppCard("Tapnob")
        const addButton = tapnobCard.getByRole("button", {
            name: "Add",
            exact: true,
        })
        await expect(addButton).toBeVisible()
        await addButton.click()

        await expect(
            tapnobCard.getByRole("button", { name: "Added", exact: true }),
        ).toBeVisible()
        await expect(
            tapnobCard.getByRole("button", { name: "Added", exact: true }),
        ).toBeDisabled()
    })

    test("after installing, app shows Added in details modal", async ({
        page,
        catalogPage,
    }) => {
        await injectFediMock(page)
        await page.goto("/", { waitUntil: "domcontentloaded" })
        await catalogPage.waitForCatalogReady()

        const tapnobCard = catalogPage.getMiniAppCard("Tapnob")
        await tapnobCard
            .getByRole("button", { name: "Add", exact: true })
            .click()
        await expect(
            tapnobCard.getByRole("button", { name: "Added", exact: true }),
        ).toBeVisible()

        await catalogPage.clickMiniAppCard("Tapnob")

        const dialog = catalogPage.getDetailsDialog()
        await expect(
            dialog.getByRole("button", { name: "Added", exact: true }),
        ).toBeVisible()
        await expect(
            dialog.getByRole("button", { name: "Added", exact: true }),
        ).toBeDisabled()
    })

    test("installing one app does not affect other apps", async ({
        page,
        catalogPage,
    }) => {
        await injectFediMock(page)
        await page.goto("/", { waitUntil: "domcontentloaded" })
        await catalogPage.waitForCatalogReady()

        const tapnobCard = catalogPage.getMiniAppCard("Tapnob")
        await tapnobCard
            .getByRole("button", { name: "Add", exact: true })
            .click()
        await expect(
            tapnobCard.getByRole("button", { name: "Added", exact: true }),
        ).toBeVisible()

        const ppqCard = catalogPage.getMiniAppCard("PPQ")
        await expect(
            ppqCard.getByRole("button", { name: "Add", exact: true }),
        ).toBeVisible()
    })

    test("multiple apps can be installed in sequence", async ({
        page,
        catalogPage,
    }) => {
        await injectFediMock(page)
        await page.goto("/", { waitUntil: "domcontentloaded" })
        await catalogPage.waitForCatalogReady()

        const tapnobCard = catalogPage.getMiniAppCard("Tapnob")
        await tapnobCard
            .getByRole("button", { name: "Add", exact: true })
            .click()
        await expect(
            tapnobCard.getByRole("button", { name: "Added", exact: true }),
        ).toBeVisible()

        const ppqCard = catalogPage.getMiniAppCard("PPQ")
        await ppqCard.getByRole("button", { name: "Add", exact: true }).click()
        await expect(
            ppqCard.getByRole("button", { name: "Added", exact: true }),
        ).toBeVisible()

        await expect(
            tapnobCard.getByRole("button", { name: "Added", exact: true }),
        ).toBeVisible()
    })

    test("install hands the app an absolute icon url", async ({
        page,
        catalogPage,
    }) => {
        await injectFediMock(page)
        await page.goto("/", { waitUntil: "domcontentloaded" })
        await catalogPage.waitForCatalogReady()

        const card = catalogPage.getMiniAppCard("Sats Converter")
        await card.getByRole("button", { name: "Add", exact: true }).click()
        await expect(
            card.getByRole("button", { name: "Added", exact: true }),
        ).toBeVisible()

        const [call] = await getInstallCalls(page)
        expect(call.imageUrl).toMatch(/^https?:\/\//)
        expect(new URL(call.imageUrl).pathname).toBe("/satsconverter.png")
    })
})
