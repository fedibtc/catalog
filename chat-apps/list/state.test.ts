import { expect, test } from "bun:test"
import {
    List,
    MAX_ITEMS,
    MAX_TEXT,
    applyToList,
    countDone,
    emptyList,
} from "./state"

type Sent = [sender: string, op: Record<string, unknown>]

const fold = (...sent: Array<Sent>): List => {
    const list = emptyList()
    for (const [sender, op] of sent) applyToList(list, op, sender)
    return list
}
const add = (id: string, text = id): Sent => ["ana", { type: "add", id, text }]

test("everybody can add, rename, tick and delete", () => {
    const list = fold(
        ["ana", { type: "title", text: "  Sunday\n" }],
        add("a", "Ball"),
        add("b", "Bibs"),
        ["luis", { type: "rename", id: "a", text: "Two balls" }],
        ["luis", { type: "tick", id: "a", done: true }],
        ["sofia", { type: "delete", id: "b" }],
    )
    expect(list.title).toBe("Sunday")
    expect([...list.items]).toEqual([["a", { text: "Two balls", done: true }]])
    expect(countDone(list)).toBe(1)
})

test("the first to take an item has it, and only they give it back", () => {
    const take = (sender: string, on: boolean): Sent => [
        sender,
        { type: "take", id: "a", on },
    ]
    const whoHas = (...sent: Array<Sent>) =>
        fold(add("a"), ...sent).items.get("a")?.who
    expect(whoHas(take("ana", true), take("luis", true))).toBe("ana")
    expect(whoHas(take("ana", true), take("luis", false))).toBe("ana")
    expect(whoHas(take("ana", true), take("ana", false))).toBeUndefined()
})

test("steps for an item that is gone do nothing", () => {
    const gone: Array<Sent> = ["rename", "tick", "take", "delete"].map(
        (type) => ["luis", { type, id: "a", text: "x", done: true, on: true }],
    )
    expect(
        fold(add("a"), ["ana", { type: "delete", id: "a" }], ...gone).items
            .size,
    ).toBe(0)
})

test("what isn't valid changes nothing", () => {
    const before = fold(add("a", "Ball"))
    const bad: Array<Record<string, unknown>> = [
        {},
        { type: "add" },
        { type: "add", id: "b" },
        { type: "add", id: "b", text: " \u202e\n " },
        { type: "add", id: "b", text: { toString: "x" } },
        { type: "add", id: "__proto__", text: "x" },
        { type: "add", id: 7, text: "x" },
        { type: "add", id: "a", text: "Taken" },
        { type: "rename", id: "a", text: "" },
        { type: "rename", id: "a", text: ["x"] },
        { type: "take", id: "a", on: "yes" },
        { type: "constructor", id: "a" },
    ]
    const after = fold(add("a", "Ball"), ...bad.map((op): Sent => ["luis", op]))
    expect(after).toEqual(before)
})

test("text and items have a limit", () => {
    const many = Array.from({ length: MAX_ITEMS + 5 }, (_, at) => add(`i${at}`))
    expect(fold(...many).items.size).toBe(MAX_ITEMS)
    const long = fold(add("a", "\u{1f34a}".repeat(1_000))).items.get("a")?.text
    expect(Array.from(long ?? "")).toHaveLength(MAX_TEXT)
    expect(long?.endsWith("\u{1f34a}")).toBe(true)
})
