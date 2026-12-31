import { afterEach, beforeEach, expect, test } from "bun:test"
import { share } from "./share"
import type { Update, Webxdc } from "./webxdc"

/** A chat with one phone that hands over updates when the test says so. */
function makeChat(isPlain = false) {
    const sent: Array<{ payload: unknown; summary?: string }> = []
    let listener: (update: Update) => void = () => undefined
    let restart = () => undefined as void
    let held: { payload: unknown } | null = null
    const fedi: Webxdc["fedi"] = {
        language: "en",
        names: { luis: "Luis" },
        starter: "ana",
        setup: {},
        removed: [],
        isFull: false,
        onChange: () => undefined,
        onRestart: (forget) => (restart = forget),
        setPending: (update) => (held = update),
    }
    const webxdc: Webxdc = {
        selfAddr: "ana",
        selfName: "Ana",
        sendUpdate: (update) => sent.push(update),
        setUpdateListener: (added) => (listener = added),
        ...(isPlain ? {} : { fedi }),
    }
    const shared = share<Array<string>, { word: string }>(
        webxdc,
        {
            empty: () => [],
            copy: (words) => [...words],
            apply: (words, { word }, sender) =>
                words.push(`${sender}:${String(word)}`),
            summary: (words) => `${words.length} words`,
            wait: 1_000,
        },
        () => undefined,
    )
    return {
        fedi,
        sent,
        shared,
        restart: () => restart(),
        pending: () => held,
        arrive: (payload: unknown, sender?: string) =>
            listener({ payload, sender, serial: 1, max_serial: 1 }),
    }
}

// bun has no fake timers yet
const real = { setTimeout, clearTimeout, now: Date.now }
let now = 0
let timers: Array<{ at: number; run: () => void }> = []

const passTime = (milliseconds: number) => {
    const end = now + milliseconds
    for (;;) {
        timers.sort((a, b) => a.at - b.at)
        if (!timers.length || timers[0].at > end) break
        const [next] = timers.splice(0, 1)
        now = next.at
        next.run()
    }
    now = end
}

beforeEach(() => {
    now = 1_800_000_000_000
    timers = []
    Date.now = () => now
    Object.assign(globalThis, {
        setTimeout: (run: () => void, wait: number) => {
            const timer = { at: now + wait, run }
            timers.push(timer)
            return timer
        },
        clearTimeout: (timer: unknown) => {
            timers = timers.filter((other) => other !== timer)
        },
    })
})
afterEach(() => {
    Date.now = real.now
    Object.assign(globalThis, {
        setTimeout: real.setTimeout,
        clearTimeout: real.clearTimeout,
    })
})

test("my steps show at once, go out together, and settle in the chat's order", () => {
    const { shared, sent, arrive } = makeChat()
    shared.send({ word: "one" })
    shared.send({ word: "two" })
    expect(shared.state()).toEqual(["ana:one", "ana:two"])
    expect(sent).toHaveLength(0)
    passTime(1_000)
    expect(sent).toHaveLength(1)
    expect(sent[0].summary).toBe("2 words")

    arrive({ id: "x", ops: [{ word: "first" }] }, "luis")
    expect(shared.state()).toEqual(["luis:first", "ana:one", "ana:two"])
    arrive(sent[0].payload, "ana")
    arrive({ id: "y", ops: [{ word: "last" }] }, "luis")
    expect(shared.state()).toEqual([
        "luis:first",
        "ana:one",
        "ana:two",
        "luis:last",
    ])
})

test("the chat has what waits, in case the page closes", () => {
    const { shared, sent, pending } = makeChat()
    shared.send({ word: "one" })
    shared.send({ word: "two" })
    expect(pending()).toMatchObject({
        payload: { ops: [{ word: "one" }, { word: "two" }] },
        summary: "2 words",
    })
    passTime(1_000)
    expect(sent).toHaveLength(1)
    expect(pending()).toBeNull()
})

test("a step that never comes back isn't shown for ever", () => {
    const { shared, sent, arrive } = makeChat()
    shared.send({ word: "lost" })
    shared.flush()
    shared.send({ word: "kept" })
    shared.flush()
    arrive(sent[1].payload, "ana")
    expect(shared.state()).toEqual(["ana:kept", "ana:lost"])
    passTime(30_000)
    expect(shared.state()).toEqual(["ana:kept"])
    // it was only slow
    arrive(sent[0].payload, "ana")
    expect(shared.state()).toEqual(["ana:kept", "ana:lost"])
})

test("nobody makes my step settle by repeating its id", () => {
    const { shared, sent, arrive } = makeChat()
    shared.send({ word: "one" })
    shared.flush()
    arrive({ ...(sent[0].payload as object), ops: [] }, "luis")
    expect(shared.state()).toEqual(["ana:one"])
})

test("never more updates or bytes than the chat takes", () => {
    const { shared, sent } = makeChat()
    for (let at = 0; at < 60; at++) {
        shared.send({ word: "\u{1f34a}".repeat(5_000) })
        shared.flush()
    }
    expect(sent).toHaveLength(15)
    passTime(10_000)
    expect(sent).toHaveLength(30)
    passTime(30_000)
    expect(sent).toHaveLength(60)
    for (const { payload } of sent)
        expect(Buffer.byteLength(JSON.stringify(payload))).toBeLessThan(32_000)

    const words = makeChat()
    for (let at = 0; at < 500; at++)
        words.shared.send({ word: "x".repeat(200) })
    words.shared.flush()
    expect(words.sent.length).toBeLessThan(6)
    expect(
        words.sent.flatMap(({ payload }) => (payload as { ops: [] }).ops),
    ).toHaveLength(500)
})

test("a full chat shows what everybody has, and takes no more", () => {
    const { shared, sent, arrive, fedi } = makeChat()
    arrive({ id: "x", ops: [{ word: "first" }] }, "luis")
    shared.send({ word: "late" })
    Object.assign(fedi as object, { isFull: true })
    arrive({ id: "y", ops: [] }, "luis")
    passTime(1_000)
    shared.send({ word: "later" })
    expect(shared.state()).toEqual(["luis:first"])
    expect(sent).toHaveLength(0)
})

test("after a restart everything comes again", () => {
    const { shared, sent, arrive, restart } = makeChat()
    shared.send({ word: "one" })
    shared.flush()
    arrive(sent[0].payload, "ana")
    shared.send({ word: "two" })
    restart()
    expect(shared.state()).toEqual(["ana:two"])
    arrive({ id: "x", ops: [{ word: "late" }] }, "luis")
    arrive(sent[0].payload, "ana")
    expect(shared.state()).toEqual(["luis:late", "ana:one", "ana:two"])
})

test("payloads that aren't ours", () => {
    const { shared, arrive } = makeChat()
    const payloads = [
        undefined,
        null,
        1,
        "x",
        [],
        {},
        { ops: "x" },
        { ops: [1, null, []] },
    ]
    for (const payload of payloads) arrive(payload, "luis")
    arrive({ from: "luis", ops: [{ word: "who?" }] })
    expect(shared.state()).toEqual([])
})

test("names come from the chat", () => {
    const { shared, arrive } = makeChat()
    arrive({ id: "x", name: "Ana", ops: [] }, "sofia-with-a-long-id")
    expect(shared.nameOf("luis")).toBe("Luis")
    expect(shared.nameOf("sofia-with-a-long-id")).toBe("sofia-wi")
    expect(shared.nameOf("constructor")).toBe("construc")
})

test("in another messenger the payload says who sent it", () => {
    const { shared, sent, arrive } = makeChat(true)
    shared.send({ word: "one" })
    shared.flush()
    expect(sent[0].payload).toMatchObject({ from: "ana", name: "Ana" })
    arrive(sent[0].payload)
    arrive({ id: "x", from: "luis", name: "Luis", ops: [{ word: "two" }] })
    expect(shared.state()).toEqual(["ana:one", "luis:two"])
    expect(shared.nameOf("luis")).toBe("Luis")
})
