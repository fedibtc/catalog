import { mkdirSync, writeFileSync } from "fs"
import path from "path"
import {
    checkScript,
    hashOf,
    metaFile,
    readMeta,
    scriptFile,
} from "../app/lib/chatApps"
import { bundle } from "./bundle"

const [id] = process.argv.slice(2)
if (!id) throw new Error("Usage: bun run chat-apps:build <id>")

const meta = readMeta(id)
const script = Buffer.from(await bundle(id))
checkScript(script)

const sha256 = hashOf(script)
const file = scriptFile(sha256)
mkdirSync(path.dirname(file), { recursive: true })
writeFileSync(file, script)

const versions = [sha256, ...meta.versions.filter((hash) => hash !== sha256)]
writeFileSync(
    metaFile(id),
    `${JSON.stringify({ ...meta, versions }, null, 4)}\n`,
)
console.log(`${file}, ${script.length} bytes`)
