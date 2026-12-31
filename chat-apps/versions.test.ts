import { expect, test } from "bun:test"
import { hashOf, readMeta } from "../app/lib/chatApps"
import { bundle } from "./bundle"

// Else run `bun run chat-apps:build <id>`
test.each(["list", "whiteboard", "marbles", "chess", "go"])(
    "the newest version of %s is built from its source",
    async (id) => {
        expect(readMeta(id).versions[0]).toBe(hashOf(await bundle(id)))
    },
)
