import { expect, test } from "bun:test"
import {
    MAX_POINTS,
    Shape,
    applyToBoard,
    copyBoard,
    emptyBoard,
    shapesOf,
    stepToUndo,
} from "./state"

type Sent = [sender: string, op: Record<string, unknown>]

const line: Shape = {
    kind: "line",
    colour: 1,
    width: 0,
    points: [10, 20, 110, 220],
}
const fold = (...sent: Array<Sent>) => {
    const board = emptyBoard()
    for (const [sender, op] of sent) applyToBoard(board, op, sender)
    return board
}
const add = (sender: string, id: string, shape: unknown = line): Sent => [
    sender,
    { type: "add", step: id, id, shape },
]
const move = (sender: string, step: string, id: string, x: number): Sent => [
    sender,
    { type: "move", step, id, x, y: 0 },
]
const remove = (sender: string, step: string, id: string): Sent => [
    sender,
    { type: "delete", step, id },
]
const undo = (sender: string, step: string): Sent => [
    sender,
    { type: "undo", step },
]
const seen = (...sent: Array<Sent>) => [...shapesOf(fold(...sent))]

test("a move takes every point along, and the last one wins", () => {
    expect(
        seen(
            add("ana", "a"),
            move("ana", "m1", "a", 5),
            move("luis", "m2", "a", 50),
        ),
    ).toEqual([["a", { ...line, points: [50, 0, 150, 200] }]])
})

test("undo takes back my own steps, one by one", () => {
    const steps = [
        add("ana", "a"),
        add("luis", "b"),
        move("ana", "m", "a", 5),
        remove("ana", "d", "a"),
    ]
    const moved = { ...line, points: [5, 0, 105, 200] }
    const undone = [undo("ana", "d"), undo("ana", "m"), undo("ana", "a")]
    const after = (count: number) => seen(...steps, ...undone.slice(0, count))
    expect(after(0)).toEqual([["b", line]])
    // back in its old place, under what came later
    expect(after(1)).toEqual([
        ["a", moved],
        ["b", line],
    ])
    expect(after(2)).toEqual([
        ["a", line],
        ["b", line],
    ])
    expect(after(3)).toEqual([["b", line]])
    expect(stepToUndo(fold(...steps, ...undone), "ana")).toBeUndefined()
    expect(stepToUndo(fold(...steps, ...undone), "luis")).toBe("b")
})

test("nobody undoes what somebody changed since, or another's step", () => {
    const changed = [add("ana", "a"), move("luis", "m", "a", 5)]
    expect(stepToUndo(fold(...changed), "ana")).toBeUndefined()
    expect(seen(...changed, undo("ana", "a"))).toEqual(seen(...changed))
    expect(seen(...changed, undo("ana", "m"))).toEqual(seen(...changed))
    // and it is possible again once they take that back
    expect(seen(...changed, undo("luis", "m"), undo("ana", "a"))).toEqual([])
})

test("a changed text is one step", () => {
    const text = { kind: "text", colour: 0, width: 1, points: [500, 600] }
    const steps = [
        add("ana", "a", { ...text, text: "10:00" }),
        remove("luis", "s", "a"),
        [
            "luis",
            {
                type: "add",
                step: "s",
                id: "b",
                shape: { ...text, text: "11:00" },
            },
        ],
    ] as Array<Sent>
    const words = (...sent: Array<Sent>) =>
        seen(...sent).map(([, shape]) => shape.text)
    expect(words(...steps)).toEqual(["11:00"])
    expect(words(...steps, undo("luis", "s"))).toEqual(["10:00"])
    // all of the step or nothing
    expect(
        words(...steps, move("ana", "m", "b", 9), undo("luis", "s")),
    ).toEqual(["11:00"])
})

test("a late update changes the board as if it had been there before", () => {
    const late = move("luis", "m", "a", 5)
    const steps = [add("ana", "a"), undo("ana", "a")]
    expect(seen(...steps)).toEqual([])
    expect(seen(steps[0], late, steps[1])).toHaveLength(1)
})

test("a copy stays as it was", () => {
    const board = fold(add("ana", "a"))
    const copy = copyBoard(board)
    applyToBoard(copy, { type: "undo", step: "a" }, "ana")
    expect(shapesOf(board).size).toBe(1)
    expect(shapesOf(copy).size).toBe(0)
})

test("what isn't valid changes nothing", () => {
    const shapes: Array<unknown> = [
        null,
        "line",
        {},
        { ...line, kind: "image" },
        { ...line, kind: "constructor" },
        { ...line, colour: 6 },
        { ...line, colour: "1" },
        { ...line, width: -1 },
        { ...line, width: 0.5 },
        { ...line, points: [1, 2, 3] },
        { ...line, points: [1, 2, 3, 4, 5, 6] },
        { ...line, points: [0, 0, 1001, 0] },
        { ...line, points: [0, 0, 1.5, 0] },
        { ...line, points: [0, 0, null, 0] },
        { ...line, points: { length: 4 } },
        { ...line, kind: "pen", points: [] },
        { ...line, kind: "pen", points: Array(MAX_POINTS * 2 + 2).fill(1) },
        { ...line, kind: "text", points: [1, 2] },
        { ...line, kind: "text", points: [1, 2], text: "\n" },
    ]
    for (const shape of shapes) expect(seen(add("eve", "x", shape))).toEqual([])

    const ops: Array<Record<string, unknown>> = [
        {},
        { type: "add", step: "x", id: "x" },
        { type: "add", id: "x", shape: line },
        { type: "add", step: "x", id: "__proto__", shape: line },
        { type: "add", step: "x", id: "a", shape: { ...line, colour: 2 } },
        { type: "move", step: "x", id: "a", x: 1e9, y: 0 },
        { type: "move", step: "x", id: "a", x: "1", y: 0 },
        { type: "move", step: "x", id: "b", x: 1, y: 0 },
        { type: "paint", step: "x", id: "a" },
        { type: "undo", step: "a" },
        { type: "undo" },
    ]
    for (const op of ops)
        expect(seen(add("ana", "a"), ["eve", op])).toEqual([["a", line]])
})

test("a shape keeps only what it needs", () => {
    const [[, shape]] = seen(
        add("eve", "x", { ...line, extra: "x".repeat(99) }),
    )
    expect(shape).toEqual(line)
})
