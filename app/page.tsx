import { readFileSync } from "fs"
import { Suspense } from "react"
import PageContent from "./content"
import { loadGroups } from "./lib/loadMods"

export default async function Index() {
    const { newModIds: newMiniAppIds }: { newModIds: string[] } = JSON.parse(
        readFileSync("newMods.json", "utf8"),
    )

    const groups = loadGroups()

    return (
        <Suspense fallback={<div>Loading...</div>}>
            <PageContent groups={groups} newMiniAppIds={newMiniAppIds} />
        </Suspense>
    )
}
