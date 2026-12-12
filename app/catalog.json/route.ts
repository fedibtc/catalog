import { loadGroups } from "../lib/loadMods"

// Built once at deploy time from mods/: the Fedi app's Mini Apps tab reads it.
export const dynamic = "force-static"

export function GET() {
    const groups = loadGroups()

    return Response.json({
        version: 1,
        categories: groups.map((group) => ({
            code: group.code,
            title: group.meta.title,
        })),
        miniApps: groups.flatMap((group) =>
            group.mods.map((mod) => ({
                id: mod.id,
                name: mod.name,
                url: mod.url,
                // a relative icon is a file in public/, served from the site root
                iconUrl: mod.iconUrl.replace(/^\.\//, "/"),
                description: mod.description,
                keywords: mod.keywords,
                categoryCode: mod.categoryCode,
                dateAdded: mod.dateAdded,
            })),
        ),
    })
}
