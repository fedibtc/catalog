import { cleanText, isRecord, newId } from "./clean"
import type { Webxdc } from "./webxdc"

/** How an app makes its state out of everybody's steps. */
export interface Rules<State, Op> {
    empty(): State
    copy(state: State): State
    /** Must ignore what isn't valid: anyone can send anything. */
    apply(state: State, op: Record<string, unknown>, sender: string): void
    /** The line on the card in the chat. */
    summary(state: State): string
    /** Milliseconds in which steps are collected into one update. */
    wait: number
    /** Only for the type of `send`. */
    op?: Op
}

interface Payload {
    id: string
    ops: Array<object>
    from?: string
    name?: string
}

// The chat drops what is over 20 updates in 10 seconds or 32 KB
const PERIOD = 10_000
const MAX_SENDS = 15
// By then a sent step is back from the chat, or it got lost
const LOST_AFTER = 30_000
const MAX_BYTES = 30_000
const MAX_OPS = 2_000

const bytesOf = (value: unknown) =>
    new TextEncoder().encode(JSON.stringify(value)).length

/**
 * One state for everybody in the chat: the updates in the chat's order, and on
 * top of them my own steps that aren't back from the chat yet.
 */
export function share<State, Op extends object>(
    webxdc: Webxdc,
    rules: Rules<State, Op>,
    onChange: () => void,
) {
    const { fedi, selfAddr } = webxdc
    const saidNames = new Map<string, string>()
    let settled = rules.empty()
    let sent: Array<Payload> = []
    let queue: Array<Op> = []
    let sendTimes: Array<number> = []
    let timer: ReturnType<typeof setTimeout> | undefined
    let view: State | undefined

    const isFull = () => fedi?.isFull ?? false

    function changed() {
        view = undefined
        onChange()
    }

    function apply(state: State, ops: unknown, sender: string) {
        if (!Array.isArray(ops)) return
        for (const op of ops.slice(0, MAX_OPS))
            if (isRecord(op)) rules.apply(state, op, sender)
    }

    function state(): State {
        if (view) return view
        // what didn't fit any more never comes back, so don't show it
        if (isFull() || (!sent.length && !queue.length)) return (view = settled)
        view = rules.copy(settled)
        for (const { ops } of sent) apply(view, ops, selfAddr)
        for (const op of queue) apply(view, [op], selfAddr)
        return view
    }

    function countNextOps(): number {
        let bytes = 0
        let count = 0
        while (count < queue.length && count < MAX_OPS) {
            bytes += bytesOf(queue[count]) + 1
            if (count > 0 && bytes > MAX_BYTES) break
            count++
        }
        return count
    }

    const summary = () => rules.summary(state()).slice(0, 100)

    /** The page can close at any time, also while steps wait here. */
    function handOverQueue() {
        const ops = queue.slice(0, countNextOps())
        fedi?.setPending(
            ops.length
                ? { payload: { id: newId(), ops }, summary: summary() }
                : null,
        )
    }

    /** Doesn't go on showing a step that nobody else has. */
    function forgetIfLost(payload: Payload) {
        setTimeout(() => {
            if (!sent.includes(payload)) return
            sent = sent.filter((other) => other !== payload)
            changed()
        }, LOST_AFTER)
    }

    function flush() {
        clearTimeout(timer)
        timer = undefined
        if (isFull()) queue = []
        const now = Date.now()
        sendTimes = sendTimes.filter((time) => now - time < PERIOD)
        while (queue.length && sendTimes.length < MAX_SENDS) {
            const payload: Payload = {
                id: newId(),
                ops: queue.splice(0, countNextOps()),
            }
            if (!fedi) {
                payload.from = selfAddr
                payload.name = webxdc.selfName
            }
            sent.push(payload)
            sendTimes.push(now)
            webxdc.sendUpdate({ payload, summary: summary() }, "")
            forgetIfLost(payload)
        }
        if (queue.length) timer = setTimeout(flush, sendTimes[0] + PERIOD - now)
        handOverQueue()
    }

    fedi?.onChange(changed)
    fedi?.onRestart(() => {
        settled = rules.empty()
        changed()
    })
    webxdc.setUpdateListener(({ payload, sender: known }) => {
        if (!isRecord(payload)) return
        const sender = known ?? (fedi ? "" : cleanText(payload.from, 200))
        if (!sender) return
        if (!fedi) saidNames.set(sender, cleanText(payload.name, 60))
        apply(settled, payload.ops, sender)
        if (sender === selfAddr)
            sent = sent.filter(({ id }) => id !== payload.id)
        changed()
    }, 0)

    return {
        self: selfAddr,
        state,
        isFull,
        send(...ops: Array<Op>) {
            if (isFull()) return
            queue.push(...ops)
            timer ??= setTimeout(flush, rules.wait)
            changed()
            handOverQueue()
        },
        /** Sends what waits, for when the page closes. */
        flush,
        nameOf(id: string): string {
            const names = fedi?.names ?? {}
            const known = Object.prototype.hasOwnProperty.call(names, id)
                ? names[id]
                : saidNames.get(id)
            return cleanText(known, 60) || id.slice(0, 8)
        },
    }
}
