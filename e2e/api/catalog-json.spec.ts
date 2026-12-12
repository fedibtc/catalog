import { expect, test } from "@playwright/test"
import { readdirSync, statSync } from "fs"
import path from "path"

// every mini app folder in mods/, which a broken meta.json would drop silently
function modFolders() {
    return readdirSync("mods")
        .filter((dir) => statSync(path.join("mods", dir)).isDirectory())
        .flatMap((dir) =>
            readdirSync(path.join("mods", dir))
                .filter((mod) =>
                    statSync(path.join("mods", dir, mod)).isDirectory(),
                )
                .map((mod) => `${dir}/${mod}`),
        )
}

test.describe("catalog.json", () => {
    test("lists every mini app in mods/ with the fields the Fedi app reads", async ({
        request,
    }) => {
        const response = await request.get("/catalog.json")
        expect(response.ok()).toBe(true)
        const catalog = await response.json()

        expect(catalog.version).toBe(1)
        expect(catalog.miniApps).toHaveLength(modFolders().length)

        const codes = catalog.categories.map((c: { code: string }) => c.code)
        for (const miniApp of catalog.miniApps) {
            expect(codes).toContain(miniApp.categoryCode)
            expect(miniApp.dateAdded).toMatch(/^\d{4}-\d{2}-\d{2}$/)
            expect(miniApp.iconUrl).toMatch(/^(https?:\/\/|\/)/)
            expect(typeof miniApp.name).toBe("string")
            expect(typeof miniApp.url).toBe("string")
            expect(typeof miniApp.description).toBe("string")
        }
    })

    test("orders categories as the catalog page does", async ({ request }) => {
        const catalog = await (await request.get("/catalog.json")).json()
        expect(
            catalog.categories.map((c: { title: string }) => c.title),
        ).toEqual([
            "Spend & Earn Bitcoin",
            "Misc",
            "Cash In & Cash Out",
            "Productivity",
            "Communications",
            "AI & Chatbots",
            "Games",
        ])
    })
})
