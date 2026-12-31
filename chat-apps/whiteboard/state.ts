import { cleanText, isId } from "../shared/clean"

/** Every board is this big, and the page scales it to fit. */
export const WIDTH = 1000
export const HEIGHT = 1200

export const COLOURS = [
    "#0b1013",
    "#e0452f",
    "#ff8c1f",
    "#2d8a4b",
    "#0277f2",
    "#8a4fd8",
]
export const WIDTHS = [5, 10, 20]
export const MAX_POINTS = 1000
export const MAX_TEXT = 100
export const MAX_SHAPES = 10_000
const MAX_STEP = 10

export type Drag = "line" | "arrow" | "box" | "circle"
export type Kind = "pen" | "text" | Drag

export interface Shape {
    kind: Kind
    /** A place in COLOURS. */
    colour: number
    /** A place in WIDTHS, or in the sizes of text. */
    width: number
    /** x, y, x, y: a pen's way, a drag's two ends, or the middle of a text. */
    points: Array<number>
    text?: string
}

/** An object as one step left it. */
interface Version {
    /** Missing once it is deleted. */
    shape?: Shape
    step: string
    by: string
    before?: Version
}

/** What somebody did in one go, and what they did before that. */
interface Step {
    id: string
    objects: Array<string>
    before?: Step
}

export interface Board {
    /** By id, from the bottom to the top. */
    objects: Map<string, Version>
    /** Everybody's last step that isn't undone. */
    lastSteps: Map<string, Step>
}

/** Ops with the same `step` are undone together. */
export type Op =
    | { type: "add"; step: string; id: string; shape: Shape }
    | { type: "move"; step: string; id: string; x: number; y: number }
    | { type: "delete"; step: string; id: string }
    | { type: "undo"; step: string }

export const emptyBoard = (): Board => ({
    objects: new Map(),
    lastSteps: new Map(),
})

export const copyBoard = (board: Board): Board => ({
    objects: new Map(board.objects),
    lastSteps: new Map(board.lastSteps),
})

const isOneOf = (list: Array<unknown>, value: unknown): value is number =>
    Number.isInteger(value) && (value as number) in list

const isOnBoard = (x: unknown, y: unknown) =>
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    (x as number) >= 0 &&
    (y as number) >= 0 &&
    (x as number) <= WIDTH &&
    (y as number) <= HEIGHT

function readShape(value: unknown): Shape | undefined {
    if (typeof value !== "object" || value === null) return
    const { kind, colour, width, points, text } = value as Shape
    if (!isOneOf(COLOURS, colour) || !isOneOf(WIDTHS, width)) return
    if (!Array.isArray(points) || points.length % 2) return
    for (let at = 0; at < points.length; at += 2)
        if (!isOnBoard(points[at], points[at + 1])) return

    const shape = { kind, colour, width, points }
    switch (kind) {
        case "pen":
            if (points.length < 2 || points.length > MAX_POINTS * 2) return
            return shape
        case "line":
        case "arrow":
        case "box":
        case "circle":
            return points.length === 4 ? shape : undefined
        case "text": {
            const clean = cleanText(text, MAX_TEXT)
            if (!clean || points.length !== 2) return
            return { ...shape, text: clean }
        }
    }
}

export function moveShape(shape: Shape, x: number, y: number): Shape {
    const byX = x - shape.points[0]
    const byY = y - shape.points[1]
    const points = shape.points.map((at, index) => at + (index % 2 ? byY : byX))
    return { ...shape, points }
}

/** Whether nobody changed what this step did. */
const isUndoable = (board: Board, step: Step, by: string) =>
    step.objects.every((id) => {
        const version = board.objects.get(id)
        return version?.step === step.id && version.by === by
    })

/** The step that Undo takes back for `person`: only their last one. */
export function stepToUndo(board: Board, person: string): string | undefined {
    const step = board.lastSteps.get(person)
    return step && isUndoable(board, step, person) ? step.id : undefined
}

function undo(board: Board, id: string, sender: string) {
    const step = board.lastSteps.get(sender)
    if (!step || step.id !== id || !isUndoable(board, step, sender)) return
    for (const object of step.objects) {
        const { before } = board.objects.get(object) as Version
        board.objects.set(object, before ?? { step: "", by: "" })
    }
    if (step.before) board.lastSteps.set(sender, step.before)
    else board.lastSteps.delete(sender)
}

/** Versions are replaced, never changed, so that a copy can share them. */
export function applyToBoard(
    board: Board,
    op: Record<string, unknown>,
    sender: string,
) {
    const { objects, lastSteps } = board
    const { type, step, id } = op
    if (!isId(step)) return
    if (type === "undo") return undo(board, step, sender)
    if (!isId(id)) return

    const before = objects.get(id)
    let shape: Shape | undefined
    if (type === "add") {
        if (before || objects.size >= MAX_SHAPES) return
        shape = readShape(op.shape)
        if (!shape) return
    } else {
        if (!before?.shape) return
        if (type === "move") {
            if (!isOnBoard(op.x, op.y)) return
            shape = moveShape(before.shape, op.x as number, op.y as number)
        } else if (type !== "delete") return
    }

    const last = lastSteps.get(sender)
    const isSameStep = last?.id === step
    // one step changes an object once, so that undoing it is one way back
    if (isSameStep && last.objects.includes(id)) return
    if (isSameStep && last.objects.length >= MAX_STEP) return
    objects.set(id, { shape, step, by: sender, before })
    lastSteps.set(sender, {
        id: step,
        objects: isSameStep ? [...last.objects, id] : [id],
        before: isSameStep ? last.before : last,
    })
}

export function shapesOf(board: Board): Map<string, Shape> {
    const shapes = new Map<string, Shape>()
    board.objects.forEach(({ shape }, id) => {
        if (shape) shapes.set(id, shape)
    })
    return shapes
}
