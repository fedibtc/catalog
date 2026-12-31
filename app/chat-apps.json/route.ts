import { loadChatApps } from "../lib/chatApps"

// Built once at deploy time from chat-apps/: the Fedi app offers them in chats.
export const dynamic = "force-static"

export function GET() {
    return Response.json({ version: 1, apps: loadChatApps() })
}
