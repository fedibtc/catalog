import { bundle } from "../bundle"
import { devPage } from "./page"

const [id] = process.argv.slice(2)
if (!id) throw new Error("Usage: bun run chat-apps:dev <id>")

const server = Bun.serve({
    port: 3024,
    async fetch(request) {
        const { pathname, searchParams } = new URL(request.url)
        if (pathname !== "/") return new Response(null, { status: 404 })
        const language = searchParams.get("language") ?? "en"
        // built again for every load, so a reload shows a change
        return new Response(devPage(await bundle(id), { language }), {
            headers: { "content-type": "text/html" },
        })
    },
})
console.log(`Three people in one chat: ${server.url}?language=en`)
