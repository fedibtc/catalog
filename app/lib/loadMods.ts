import { existsSync, readFileSync, readdirSync } from "fs"
import path from "path"
import { CategoryCode } from "./categories"
import { Mod, ModGroup, groupSchema, modSchema } from "./schemas"

export interface GroupContent {
    meta: ModGroup
    code: CategoryCode
    mods: Array<Mod>
}

export function parseFile<T>(file: string, parse: (json: unknown) => T): T {
    try {
        return parse(JSON.parse(readFileSync(file, "utf8")))
    } catch (error) {
        throw new Error(`${file} is not valid`, { cause: error })
    }
}

/** Folders in `parent` that have a `meta.json`. */
export function foldersIn(parent: string): Array<string> {
    return readdirSync(parent).filter((name) =>
        existsSync(path.join(parent, name, "meta.json")),
    )
}

/**
 * Reads every section in `mods/`, ordered by its `order`. A `meta.json` that
 * does not fit the schema fails the build, so no mini app drops out unnoticed.
 */
export function loadGroups(): Array<GroupContent> {
    return foldersIn("mods")
        .map((dir) => ({
            meta: parseFile(path.join("mods", dir, "meta.json"), (json) =>
                groupSchema.parse(json),
            ),
            code: dir as CategoryCode,
            mods: foldersIn(path.join("mods", dir)).map((mod) =>
                parseFile(path.join("mods", dir, mod, "meta.json"), (json) =>
                    modSchema.parse({ ...(json as object), categoryCode: dir }),
                ),
            ),
        }))
        .sort((a, b) => a.meta.order - b.meta.order)
}
