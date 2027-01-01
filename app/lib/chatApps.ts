import { createHash } from "crypto"
import { existsSync, readFileSync } from "fs"
import path from "path"
import { z } from "zod"
import { categoryCodes } from "./categories"
import { foldersIn, parseFile } from "./loadMods"

const SOURCE = "chat-apps"
const SERVED = "public/chat-apps"
const MAX_APP_BYTES = 512 * 1024
const MAX_ICON_BYTES = 20 * 1024
const ICON_SIZE = 192

/** A text by language code. English is what the others fall back to. */
const textSchema = z
    .object({ en: z.string().min(1) })
    .catchall(z.string().min(1))

const chatAppSchema = z
    .object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        name: textSchema,
        about: textSchema,
        // Fedi lists the app there too, next to its "For chats"
        categoryCode: z.enum(categoryCodes),
        // what the app needs of Fedi: script-2 adds `starter`, `setup` and
        // `removed` to `webxdc.fedi`. Fedi leaves out what it doesn't know.
        format: z.enum(["script-1", "script-2"]),
        // SHA-256 of the files in public/chat-apps, the newest first
        versions: z.array(z.string().regex(/^[0-9a-f]{64}$/)),
    })
    .strict()

export const metaFile = (id: string) => path.join(SOURCE, id, "meta.json")

export const readMeta = (id: string) =>
    parseFile(metaFile(id), (json) => chatAppSchema.parse(json))

export const hashOf = (script: string | Buffer) =>
    createHash("sha256").update(script).digest("hex")

export const scriptFile = (sha256: string) => path.join(SERVED, `${sha256}.js`)

/** Fails for a script that the Fedi app could not run. */
export function checkScript(script: Buffer) {
    if (script.length > MAX_APP_BYTES)
        throw new Error(`${script.length} bytes is over ${MAX_APP_BYTES}`)
    // the script goes into a page, where these would end it early
    if (/<\/script|<!--/i.test(script.toString("utf8")))
        throw new Error("The script contains </script or <!--")
}

function readVersion(sha256: string, format: string) {
    const script = readFileSync(scriptFile(sha256))
    if (hashOf(script) !== sha256)
        throw new Error(`${scriptFile(sha256)} doesn't match its hash`)
    checkScript(script)
    return { sha256, size: script.length, format }
}

function checkIcon(file: string) {
    if (!existsSync(file)) throw new Error(`${file} is missing`)
    const icon = readFileSync(file)
    // a PNG starts with its signature and a chunk that has the size
    const isRightSize =
        icon.toString("latin1", 1, 4) === "PNG" &&
        icon.readUInt32BE(16) === ICON_SIZE &&
        icon.readUInt32BE(20) === ICON_SIZE
    if (!isRightSize || icon.length > MAX_ICON_BYTES)
        throw new Error(
            `${file} must be a ${ICON_SIZE} x ${ICON_SIZE} PNG of at most ${MAX_ICON_BYTES} bytes`,
        )
}

/** Every chat app with its versions. Whatever is wrong fails the build. */
export function loadChatApps() {
    return foldersIn(SOURCE).map((folder) => {
        const { id, name, about, categoryCode, format, versions } =
            readMeta(folder)
        if (id !== folder)
            throw new Error(`${metaFile(folder)} has the id "${id}"`)
        checkIcon(path.join(SERVED, `${id}.png`))
        return {
            id,
            name,
            about,
            categoryCode,
            iconUrl: `/chat-apps/${id}.png`,
            versions: versions.map((sha256) => readVersion(sha256, format)),
        }
    })
}
