import { readFileSync, readdirSync } from "fs"
import path from "path"
import { CategoryCode } from "./categories"
import { Mod, ModGroup, groupSchema, modSchema } from "./schemas"

export interface GroupContent {
    meta: ModGroup
    code: CategoryCode
    mods: Array<Mod>
}

/** Reads every section in `mods/`, ordered by its `order`. */
export function loadGroups(): Array<GroupContent> {
    const groups = readdirSync("mods")
        .map((dir) => {
            try {
                const meta = JSON.parse(
                    readFileSync(path.join("mods", dir, "meta.json"), "utf8"),
                )

                const mods = readdirSync(path.join("mods", dir)).map((mod) => {
                    try {
                        const meta = JSON.parse(
                            readFileSync(
                                path.join("mods", dir, mod, "meta.json"),
                                "utf8",
                            ),
                        )

                        return modSchema.parse({
                            ...meta,
                            categoryCode: dir,
                        })
                    } catch {
                        return null
                    }
                })

                return {
                    meta: groupSchema.parse(meta),
                    code: dir as CategoryCode,
                    mods: mods.filter(Boolean) as Array<Mod>,
                }
            } catch {
                return null
            }
        })
        .filter(Boolean) as Array<GroupContent>

    groups.sort((a, b) => a.meta.order - b.meta.order)

    return groups
}
