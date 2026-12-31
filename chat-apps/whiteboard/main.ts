import { cleanText, newId } from "../shared/clean"
import {
    TRASH,
    element,
    icon,
    onLeave,
    oncePerFrame,
    setUpPage,
} from "../shared/page"
import { share } from "../shared/share"
import { keepOnBoard, onBoard, simplify } from "./geometry"
import { Picture, boxOf, drawShape, shapeAt } from "./picture"
import {
    Board,
    COLOURS,
    Drag,
    HEIGHT,
    MAX_SHAPES,
    MAX_TEXT,
    Op,
    Shape,
    WIDTH,
    applyToBoard,
    copyBoard,
    emptyBoard,
    moveShape,
    shapesOf,
    stepToUndo,
} from "./state"
import strings from "./strings.json"
import { css } from "./style"

const { webxdc } = window
const { t, label, labelled, updateLanguage } = setUpPage(webxdc, strings, css)

type Tool = "draw" | "shapes" | "text" | "move"

const TOOL_ICONS: Record<Tool | "undo", string> = {
    draw: "M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4",
    shapes: "M4 4h10v10H4zM20 15a5.5 5.5 0 1 1-11 0a5.5 5.5 0 0 1 11 0",
    text: "M5 7V5h14v2M12 5v14M9.5 19h5",
    move: "M6 4l13 6-5.5 2.5L11 18z",
    undo: "M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4",
}
const SHAPE_ICONS: Record<Drag, string> = {
    line: "M5 19L19 5",
    arrow: "M5 19L19 5M10 5h9v9",
    box: "M4 6h16v12H4z",
    circle: "M20 12a8 8 0 1 1-16 0a8 8 0 0 1 16 0",
}
const COLOUR_NAMES = [
    "black",
    "red",
    "orange",
    "green",
    "blue",
    "purple",
] as const
const WIDTH_NAMES = ["thin", "medium", "thick"] as const
// CSS pixels around a finger, and a contact that is a hand
const REACH = 18
const PALM = 70
const PEN_REST = 5_000

let tool: Tool = "draw"
let drag: Drag = "arrow"
let isChoosingShape = false
let colour = 0
let width = 1

/** What the finger does now. */
let held:
    | { pointer: number; is: "pen"; points: Array<number> }
    | { pointer: number; is: "drag"; from: [number, number]; shape: Shape }
    | {
          pointer: number
          is: "move"
          id: string
          from: [number, number]
          shape: Shape
          now: Shape
      }
    | undefined
let picked: string | undefined
/** The text in the field, and the object that it replaces. */
let typed: { shape: Shape; replaces?: string } | undefined
let isTapUsed = false
let penAt = -PEN_REST

let shapes = new Map<string, Shape>()
let isStale = true
let hidden: string | undefined
let scale = 1

const frame = oncePerFrame(render)
const shared = share<Board, Op>(
    webxdc,
    {
        empty: emptyBoard,
        copy: copyBoard,
        apply: applyToBoard,
        summary: ({ lastSteps }) =>
            lastSteps.size ? t("people", { count: lastSteps.size }) : "",
        wait: 1_000,
    },
    () => {
        isStale = true
        frame()
    },
)

const finished = new Picture()
const top = labelled(element("canvas", { role: "img" }), "board", "aria-label")
const topContext = top.getContext("2d") as CanvasRenderingContext2D
const paper = element("div", { class: "paper" }, finished.canvas, top)
const stage = element("div", { class: "stage" }, paper)

const colourButtons = COLOURS.map((value, index) =>
    labelled(
        element(
            "button",
            {
                class: "colour",
                style: `color:${value}`,
                onclick: () => {
                    colour = index
                    render()
                },
            },
            element("span"),
        ),
        COLOUR_NAMES[index],
        "aria-label",
    ),
)
const widthButton = element(
    "button",
    {
        class: "width",
        onclick: () => {
            width = (width + 1) % WIDTH_NAMES.length
            render()
        },
    },
    element("span"),
)
const styleRow = element("div", { class: "row" }, ...colourButtons, widthButton)

const shapeButtons = (Object.keys(SHAPE_ICONS) as Array<Drag>).map((name) =>
    element(
        "button",
        {
            onclick: () => {
                drag = name
                isChoosingShape = false
                render()
            },
        },
        icon(SHAPE_ICONS[name]),
        element("span", {}, label(name)),
    ),
)
const shapeRow = element("div", { class: "dark shapes" }, ...shapeButtons)

const moveHint = element("span", { role: "status" })
const deleteButton = element(
    "button",
    { onclick: deletePicked },
    icon(TRASH),
    label("delete"),
)
const moveRow = element("div", { class: "dark" }, moveHint, deleteButton)

const field = element("input", {
    dir: "auto",
    maxlength: String(MAX_TEXT),
    enterkeyhint: "done",
    autocomplete: "off",
    oninput: showTyped,
    onblur: finishText,
    onkeydown: (event: KeyboardEvent) => {
        if (event.key === "Enter" && !event.isComposing) finishText()
    },
})
labelled(field, "write", "placeholder", "aria-label")
const textRow = element(
    "div",
    { class: "typing" },
    field,
    element(
        "button",
        {
            onpointerdown: (event: Event) => event.preventDefault(),
            onclick: finishText,
        },
        label("done"),
    ),
)

const toolButtons = (["draw", "shapes", "text", "move"] as const).map((name) =>
    element(
        "button",
        {
            onclick: () => {
                // Shapes once more: another one
                isChoosingShape =
                    name === "shapes" && (tool !== name || !isChoosingShape)
                tool = name
                picked = undefined
                render()
            },
        },
        element("span", {}, icon(TOOL_ICONS[name])),
        label(name),
    ),
)
const undoButton = element(
    "button",
    {
        onclick: () => {
            const step = stepToUndo(shared.state(), shared.self)
            if (step) shared.send({ type: "undo", step })
        },
    },
    element("span", {}, icon(TOOL_ICONS.undo)),
    label("undo"),
)
const toolRow = element(
    "div",
    { class: "tools", role: "toolbar" },
    ...toolButtons,
    undoButton,
)
const full = element("p", { class: "full", role: "status" }, label("full"))
document.body.append(
    stage,
    element("footer", {}, styleRow, shapeRow, moveRow, textRow, toolRow, full),
)

const isFull = () =>
    shared.isFull() || shared.state().objects.size >= MAX_SHAPES

const placeOf = (event: MouseEvent): [number, number] => {
    const { left, top } = paper.getBoundingClientRect()
    return [(event.clientX - left) / scale, (event.clientY - top) / scale]
}

const addShape = (shape: Shape) => {
    const id = newId()
    shared.send({ type: "add", step: id, id, shape })
}

function deletePicked() {
    if (picked) shared.send({ type: "delete", step: newId(), id: picked })
    picked = undefined
}

function keepInside(shape: Shape, byX = 0, byY = 0): Shape {
    const [x, y] = keepOnBoard(boxOf(shape), byX, byY)
    return moveShape(
        shape,
        ...onBoard(shape.points[0] + x, shape.points[1] + y),
    )
}

/** A resting hand, or a second finger. */
function isStray(event: PointerEvent): boolean {
    if (event.pointerType === "pen") {
        penAt = event.timeStamp
        // the hand was there before the pen
        if (held && held.pointer !== event.pointerId) held = undefined
        return false
    }
    if (event.pointerType === "mouse") return event.button !== 0
    return (
        !event.isPrimary ||
        Math.max(event.width, event.height) > PALM ||
        event.timeStamp - penAt < PEN_REST
    )
}

top.addEventListener("pointerdown", (event) => {
    isTapUsed = !!typed
    if (typed) finishText()
    if (isStray(event)) {
        isTapUsed = true
        return
    }
    if (held || isFull()) return
    const place = placeOf(event)
    const pointer = event.pointerId
    isChoosingShape = false
    if (tool === "draw") {
        held = { pointer, is: "pen", points: [...place] }
    } else if (tool === "shapes") {
        const from = onBoard(...place)
        const points = [...from, ...from]
        held = {
            pointer,
            is: "drag",
            from,
            shape: { kind: drag, colour, width, points },
        }
    } else if (tool === "move") {
        const id = shapeAt(shapes, ...place, REACH / scale)
        const shape = id === undefined ? undefined : shapes.get(id)
        picked = id
        if (id !== undefined && shape)
            held = { pointer, is: "move", id, from: place, shape, now: shape }
    }
    if (held) top.setPointerCapture(pointer)
    frame()
})

/** Takes what is held to where the finger is. */
function follow(event: PointerEvent) {
    if (!held) return
    const place = placeOf(event)
    if (held.is === "pen") {
        const all = event.getCoalescedEvents?.() ?? []
        for (const part of all.length ? all : [event])
            held.points.push(...placeOf(part))
    } else if (held.is === "drag") {
        const points = [...held.from, ...onBoard(...place)]
        held.shape = { ...held.shape, points }
    } else {
        const [x, y] = held.from
        held.now = keepInside(held.shape, place[0] - x, place[1] - y)
    }
}

top.addEventListener("pointermove", (event) => {
    if (event.pointerType === "pen") penAt = event.timeStamp
    if (held?.pointer !== event.pointerId) return
    follow(event)
    frame()
})

top.addEventListener("pointerup", (event) => {
    if (held?.pointer !== event.pointerId) return
    // on a busy page the last move is only in here
    follow(event)
    const was = held
    held = undefined
    if (was.is === "pen") {
        const points = simplify(was.points)
        addShape({ kind: "pen", colour, width, points })
    } else if (was.is === "drag") {
        const [x1, y1, x2, y2] = was.shape.points
        // a tap draws nothing
        if (Math.hypot(x2 - x1, y2 - y1) > 12) addShape(was.shape)
    } else {
        const [x, y] = was.now.points
        if (x !== was.shape.points[0] || y !== was.shape.points[1])
            shared.send({ type: "move", step: newId(), id: was.id, x, y })
    }
    frame()
})

top.addEventListener("pointercancel", (event) => {
    if (held?.pointer !== event.pointerId) return
    held = undefined
    frame()
})

// phones open the keyboard for a click, not for a pointer
top.addEventListener("click", (event) => {
    if (tool !== "text" || isTapUsed || isFull()) return
    const place = placeOf(event)
    const id = shapeAt(shapes, ...place, 0)
    const there = id === undefined ? undefined : shapes.get(id)
    if (there?.kind === "text") typed = { shape: there, replaces: id }
    else {
        const points = onBoard(...place)
        typed = { shape: { kind: "text", colour, width, points, text: "" } }
    }
    field.value = typed.shape.text ?? ""
    render()
    field.focus()
})

function showTyped() {
    if (!typed) return
    const text = cleanText(field.value, MAX_TEXT)
    typed = { ...typed, shape: { ...typed.shape, text } }
    frame()
}

function finishText() {
    if (!typed) return
    showTyped()
    const { shape, replaces } = typed
    typed = undefined
    const step = newId()
    const before = replaces === undefined ? undefined : shapes.get(replaces)
    if (shape.text && shape.text !== before?.text) {
        if (replaces !== undefined && before)
            shared.send({ type: "delete", step, id: replaces })
        shared.send({
            type: "add",
            step,
            id: newId(),
            shape: keepInside(shape),
        })
    }
    field.blur()
    frame()
}

function layOut() {
    const { clientWidth, clientHeight } = stage
    if (!clientWidth || !clientHeight) return
    // the keyboard takes most of the page: keep the size, show the text
    if (!typed) scale = Math.min(clientWidth / WIDTH, clientHeight / HEIGHT)
    const boardHeight = HEIGHT * scale
    let y = (clientHeight - boardHeight) / 2
    if (typed && y < 0) {
        y = clientHeight / 2 - typed.shape.points[1] * scale
        y = Math.min(0, Math.max(clientHeight - boardHeight, y))
    }
    paper.style.width = `${WIDTH * scale}px`
    paper.style.height = `${boardHeight}px`
    paper.style.transform = `translate(${(clientWidth - WIDTH * scale) / 2}px,${y}px)`

    const density = Math.min(window.devicePixelRatio || 1, 3)
    const pixelWidth = Math.round(WIDTH * scale * density)
    const pixelHeight = Math.round(boardHeight * density)
    finished.resize(pixelWidth, pixelHeight)
    if (top.width !== pixelWidth || top.height !== pixelHeight) {
        top.width = pixelWidth
        top.height = pixelHeight
    }
}

function drawTop() {
    const pixels = top.width / WIDTH
    topContext.setTransform(1, 0, 0, 1, 0, 0)
    topContext.clearRect(0, 0, top.width, top.height)
    topContext.setTransform(pixels, 0, 0, pixels, 0, 0)

    if (held?.is === "pen")
        drawShape(topContext, {
            kind: "pen",
            colour,
            width,
            points: held.points,
        })
    if (held?.is === "drag") drawShape(topContext, held.shape)
    if (held?.is === "move") drawShape(topContext, held.now)

    let framed = picked === undefined ? undefined : shapes.get(picked)
    if (held?.is === "move") framed = held.now
    if (typed) {
        framed = keepInside(typed.shape)
        drawShape(topContext, framed)
    }
    if (!framed) return
    const { left, top: y, right, bottom } = boxOf(framed)
    const space = 5 / scale
    topContext.strokeStyle = COLOURS[4]
    topContext.lineWidth = 2 / scale
    topContext.setLineDash([6 / scale, 4 / scale])
    topContext.strokeRect(
        left - space,
        y - space,
        right - left + 2 * space,
        bottom - y + 2 * space,
    )
    topContext.setLineDash([])
}

function showControls() {
    const cannotEdit = isFull()
    full.hidden = !cannotEdit
    toolRow.hidden = cannotEdit || !!typed
    textRow.hidden = !typed
    shapeRow.hidden = cannotEdit || !!typed || !isChoosingShape
    moveRow.hidden = cannotEdit || tool !== "move"
    styleRow.hidden =
        cannotEdit || !!typed || tool === "move" || isChoosingShape

    toolButtons.forEach((button, index) =>
        button.setAttribute(
            "aria-pressed",
            String(tool === ["draw", "shapes", "text", "move"][index]),
        ),
    )
    const [shapesIcon] = toolButtons[1].children
    shapesIcon.replaceChildren(
        icon(
            tool === "shapes" && !isChoosingShape
                ? SHAPE_ICONS[drag]
                : TOOL_ICONS.shapes,
        ),
    )
    shapeButtons.forEach((button, index) =>
        button.setAttribute(
            "aria-pressed",
            String(drag === Object.keys(SHAPE_ICONS)[index]),
        ),
    )
    colourButtons.forEach((button, index) =>
        button.setAttribute("aria-pressed", String(colour === index)),
    )
    widthButton.setAttribute("aria-label", t(WIDTH_NAMES[width]))
    widthButton.className = `width ${WIDTH_NAMES[width]}`
    undoButton.disabled = !stepToUndo(shared.state(), shared.self)
    moveHint.textContent = t(picked === undefined ? "tap-to-pick" : "drag-it")
    deleteButton.hidden = picked === undefined
}

function render() {
    updateLanguage()
    if (isStale) shapes = shapesOf(shared.state())
    if (picked !== undefined && !shapes.has(picked)) picked = undefined
    if (held?.is === "move" && !shapes.has(held.id)) held = undefined
    if (isFull()) held = typed = undefined

    showControls()
    layOut()
    const hide = held?.is === "move" ? held.id : typed?.replaces
    if (isStale || hide !== hidden) {
        let visible = shapes
        if (hide !== undefined) {
            visible = new Map(shapes)
            visible.delete(hide)
        }
        finished.show(visible)
        hidden = hide
        isStale = false
    }
    drawTop()
}

new ResizeObserver(frame).observe(stage)
render()
onLeave(shared.flush)
