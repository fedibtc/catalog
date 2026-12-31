/**
 * A page like the one that the Fedi app makes for a chat app, and a chat around
 * it: several people side by side, whose updates take a moment to arrive.
 */
export interface Options {
    people?: Array<{ id: string; name: string }>
    language?: string
    width?: number
    height?: number
    /** The longest that an update takes to the chat, and from there to a phone. */
    delay?: number
    /** How many updates fit. */
    limit?: number
    /** Leaves out what only the Fedi app has. */
    isPlain?: boolean
}

const PEOPLE = [
    { id: "@ana:chat", name: "Ana" },
    { id: "@luis:chat", name: "Luis" },
    { id: "@sofia:chat", name: "Sofia" },
]

const CSP =
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; form-action 'none'"

const COLOURS =
    "--background:#fff;--fill:#e9e9ea;--border:#d3d4db;--text:#0b1013;--textSecondary:#6a6e73;--accent:#0277f2"

/** Runs in each phone, before the app. */
function phone(self: { id: string; name: string }, options: Options) {
    type Listener = (update: unknown) => void
    let onUpdate: Listener = () => undefined
    let onChange = () => undefined as void
    let onRestart = () => undefined as void
    let start = () => undefined as void
    const started = new Promise<void>((resolve) => (start = resolve))
    const fedi = {
        language: options.language ?? "en",
        names: {} as Record<string, string>,
        starter: options.people?.[0].id ?? "",
        setup: {},
        removed: [] as Array<string>,
        isFull: false,
        onChange: (listener: () => void) => (onChange = listener),
        onRestart: (listener: () => void) => (onRestart = listener),
        setPending: (pending: object | null) =>
            parent.postMessage({ from: self.id, pending }, "*"),
    }
    for (const { id, name } of options.people ?? []) fedi.names[id] = name

    Object.assign(window, {
        webxdc: {
            selfAddr: self.id,
            selfName: self.name,
            sendUpdate: (update: object) =>
                parent.postMessage({ from: self.id, update }, "*"),
            setUpdateListener: (listener: Listener) => {
                onUpdate = listener
                start()
            },
            ...(options.isPlain ? {} : { fedi }),
        },
    })
    window.addEventListener("message", async ({ data }) => {
        await started
        if (data.restart) onRestart()
        for (const update of data.updates) onUpdate(update)
        fedi.isFull = data.isFull
        fedi.removed = data.removed
        onChange()
    })
    parent.postMessage({ from: self.id, isReady: true }, "*")
}

/** Runs around the phones: keeps the order of the updates. */
function chat(options: Required<Options>) {
    interface Sent {
        payload: unknown
        summary?: string
        sender?: string
    }
    const log: Array<Sent> = []
    const seen = new Map<string, number>()
    const sending = new Map<string, Promise<void>>()
    const pending = new Map<string, Sent | null>()
    const removed: Array<string> = []
    const wait = () => Math.random() * options.delay
    const frameOf = (id: string) =>
        document.getElementById(id) as HTMLIFrameElement

    function deliver(id: string, restart = false) {
        const from = restart ? 0 : (seen.get(id) ?? 0)
        seen.set(id, log.length)
        const updates = log.slice(from).map((sent, index) => ({
            ...sent,
            serial: from + index + 1,
            max_serial: log.length,
        }))
        const isFull = log.length >= options.limit
        frameOf(id).contentWindow?.postMessage(
            { updates, isFull, restart, removed },
            "*",
        )
    }
    const deliverAll = () => {
        for (const { id } of options.people)
            setTimeout(() => frameOf(id) && deliver(id), wait())
    }
    function add(sender: string, update: Sent) {
        if (log.length >= options.limit) return
        // as the chat has it, not as the app does
        const { payload, summary } = JSON.parse(JSON.stringify(update))
        log.push({
            payload,
            summary,
            ...(options.isPlain ? {} : { sender }),
        })
        const line = document.getElementById("summary")
        if (line) line.textContent = summary ?? ""
        deliverAll()
    }
    window.addEventListener("message", ({ data }) => {
        if (data.isReady) return deliver(data.from)
        if (data.pending !== undefined) {
            pending.set(data.from, data.pending)
            return
        }
        // one after the other, as one phone sends them
        const before = sending.get(data.from) ?? Promise.resolve()
        sending.set(
            data.from,
            before
                .then(() => new Promise((sent) => setTimeout(sent, wait() / 3)))
                .then(() => add(data.from, data.update)),
        )
    })
    Object.assign(window, {
        chat: {
            log,
            close(id: string) {
                frameOf(id).remove()
                const last = pending.get(id)
                if (last) add(id, last)
            },
            /** Takes somebody out of the app, but not out of the chat. */
            remove(id: string) {
                removed.push(id)
                for (const person of options.people) deliver(person.id)
            },
            /** Updates that were there before, or that arrived late. */
            insert(at: number, sent: Array<Sent>) {
                log.splice(at, 0, ...sent)
                for (const { id } of options.people) deliver(id, true)
            },
        },
    })
}

const inScript = (value: unknown) =>
    JSON.stringify(value).replace(/</g, "\\u003c")

export function devPage(script: string, given: Options = {}): string {
    const options: Required<Options> = {
        people: PEOPLE,
        language: "en",
        width: 390,
        height: 560,
        delay: 300,
        limit: 5_000,
        isPlain: false,
        ...given,
    }
    const phones = options.people.map((person) => ({
        id: person.id,
        page: `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${CSP}"><style>:root{${COLOURS}}</style></head><body><script>(${phone})(${inScript(person)},${inScript(options)})</script><script>${script}</script></body></html>`,
    }))
    return `<!doctype html><meta charset="utf-8"><title>Chat app</title>
<body><style>body{margin:0;display:flex;flex-wrap:wrap;gap:12px;background:#ccc}iframe{border:0;background:#fff;width:${options.width}px;height:${options.height}px}</style>
<script>(${chat})(${inScript(options)})
for (const { id, page } of ${inScript(phones)}) {
    const frame = document.createElement("iframe")
    frame.id = id
    frame.setAttribute("sandbox", "allow-scripts")
    frame.srcdoc = page
    document.body.append(frame)
}</script><p id="summary"></p>`
}
