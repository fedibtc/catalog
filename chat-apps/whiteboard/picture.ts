import { Box, distanceToLine, wrapText } from "./geometry"
import { COLOURS, HEIGHT, Shape, WIDTH, WIDTHS } from "./state"

const TEXT_SIZES = [36, 50, 76]
const LINE_HEIGHT = 1.25

type Context = CanvasRenderingContext2D

const fontOf = (shape: Shape) =>
    `600 ${TEXT_SIZES[shape.width]}px system-ui, sans-serif`

const linesOf = (shape: Shape) =>
    wrapText(shape.text ?? "", Math.floor(1600 / TEXT_SIZES[shape.width]))

/** The two sides of an arrow's head. */
function headOf({ points: [x1, y1, x2, y2], width }: Shape): Array<number> {
    const length = Math.hypot(x2 - x1, y2 - y1)
    const size = Math.min(25 + WIDTHS[width] * 2.5, length)
    const angle = Math.atan2(y2 - y1, x2 - x1)
    return [angle + 2.6, angle - 2.6].flatMap((side) => [
        x2 + size * Math.cos(side),
        y2 + size * Math.sin(side),
    ])
}

export function drawShape(context: Context, shape: Shape) {
    const { kind, points } = shape
    const [x1, y1, x2, y2] = points
    const colour = COLOURS[shape.colour]

    if (kind === "text") {
        const size = TEXT_SIZES[shape.width] * LINE_HEIGHT
        const lines = linesOf(shape)
        context.font = fontOf(shape)
        context.fillStyle = colour
        context.textAlign = "center"
        context.textBaseline = "middle"
        lines.forEach((line, index) => {
            const y = y1 + (index - (lines.length - 1) / 2) * size
            context.fillText(line, x1, y, WIDTH)
        })
        return
    }

    if (points.length === 2) {
        context.fillStyle = colour
        context.beginPath()
        context.arc(x1, y1, WIDTHS[shape.width] / 2, 0, 2 * Math.PI)
        context.fill()
        return
    }

    context.strokeStyle = colour
    context.lineWidth = WIDTHS[shape.width]
    context.lineCap = context.lineJoin = "round"
    context.beginPath()
    if (kind === "box") {
        context.rect(x1, y1, x2 - x1, y2 - y1)
    } else if (kind === "circle") {
        const [rx, ry] = [Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2]
        context.ellipse((x1 + x2) / 2, (y1 + y2) / 2, rx, ry, 0, 0, 2 * Math.PI)
    } else {
        context.moveTo(x1, y1)
        for (let at = 2; at < points.length; at += 2)
            context.lineTo(points[at], points[at + 1])
        if (kind === "arrow") {
            const [leftX, leftY, rightX, rightY] = headOf(shape)
            context.moveTo(leftX, leftY)
            context.lineTo(x2, y2)
            context.lineTo(rightX, rightY)
        }
    }
    context.stroke()
}

const measured = new WeakMap<Shape, Box>()
let ruler: Context | null | undefined

/** What a shape covers, with the width of its lines. */
export function boxOf(shape: Shape): Box {
    const known = measured.get(shape)
    if (known) return known

    const { kind, points } = shape
    let box: Box
    if (kind === "text") {
        ruler ??= document.createElement("canvas").getContext("2d")
        const lines = linesOf(shape)
        const size = TEXT_SIZES[shape.width]
        let wide = size
        if (ruler) {
            ruler.font = fontOf(shape)
            for (const line of lines)
                wide = Math.max(wide, ruler.measureText(line).width)
        }
        // some letters reach over their line
        const halfWidth = Math.min(wide, WIDTH) / 2 + size * 0.2
        const halfHeight =
            (Math.max(lines.length, 1) * size * LINE_HEIGHT) / 2 + size * 0.1
        const [x, y] = points
        box = {
            left: x - halfWidth,
            top: y - halfHeight,
            right: x + halfWidth,
            bottom: y + halfHeight,
        }
    } else {
        const all = kind === "arrow" ? points.concat(headOf(shape)) : points
        const half = WIDTHS[shape.width] / 2 + 1
        box = { left: WIDTH, top: HEIGHT, right: 0, bottom: 0 }
        for (let at = 0; at < all.length; at += 2) {
            box.left = Math.min(box.left, all[at] - half)
            box.right = Math.max(box.right, all[at] + half)
            box.top = Math.min(box.top, all[at + 1] - half)
            box.bottom = Math.max(box.bottom, all[at + 1] + half)
        }
    }
    measured.set(shape, box)
    return box
}

function distanceTo(shape: Shape, x: number, y: number): number {
    const { kind, points } = shape
    if (kind === "text") {
        const { left, top, right, bottom } = boxOf(shape)
        return Math.hypot(
            Math.max(left - x, 0, x - right),
            Math.max(top - y, 0, y - bottom),
        )
    }
    const [x1, y1, x2, y2] = points
    let way = points
    if (points.length === 2) way = [x1, y1, x1, y1]
    if (kind === "box") way = [x1, y1, x2, y1, x2, y2, x1, y2, x1, y1]
    if (kind === "circle") {
        way = []
        for (let turn = 0; turn <= 32; turn++) {
            const angle = (turn / 16) * Math.PI
            way.push(
                (x1 + x2 + (x2 - x1) * Math.cos(angle)) / 2,
                (y1 + y2 + (y2 - y1) * Math.sin(angle)) / 2,
            )
        }
    }
    let nearest = Infinity
    for (let at = 0; at + 3 < way.length; at += 2)
        nearest = Math.min(
            nearest,
            distanceToLine(
                x,
                y,
                way[at],
                way[at + 1],
                way[at + 2],
                way[at + 3],
            ),
        )
    return Math.max(0, nearest - WIDTHS[shape.width] / 2)
}

/** The shape nearest to a place, the upper one of two as near. */
export function shapeAt(
    shapes: Map<string, Shape>,
    x: number,
    y: number,
    reach: number,
): string | undefined {
    let found: string | undefined
    let nearest = reach
    shapes.forEach((shape, id) => {
        const { left, top, right, bottom } = boxOf(shape)
        if (x < left - reach || x > right + reach) return
        if (y < top - reach || y > bottom + reach) return
        const distance = distanceTo(shape, x, y)
        if (distance > nearest) return
        nearest = distance
        found = id
    })
    return found
}

/** A canvas with finished shapes that draws only what changed. */
export class Picture {
    readonly canvas = document.createElement("canvas")
    private context = this.canvas.getContext("2d") as Context
    private shown = new Map<string, Shape>()

    /** Pixels for one step on the board. */
    private get scale() {
        return this.canvas.width / WIDTH
    }

    resize(width: number, height: number) {
        if (this.canvas.width === width && this.canvas.height === height) return
        this.canvas.width = width
        this.canvas.height = height
        const { shown } = this
        this.shown = new Map()
        this.show(shown)
    }

    show(shapes: Map<string, Shape>) {
        const { shown, context, scale } = this
        const added: Array<Shape> = []
        const changed: Array<Shape> = []
        let isOnTop = true
        let kept = 0
        shapes.forEach((shape, id) => {
            const before = shown.get(id)
            if (before === shape) {
                kept++
                // something new is under this one
                if (added.length) isOnTop = false
                return
            }
            added.push(shape)
            if (before) changed.push(before)
        })
        if (kept + changed.length < shown.size)
            shown.forEach((shape, id) => {
                if (!shapes.has(id)) changed.push(shape)
            })
        this.shown = shapes

        context.setTransform(scale, 0, 0, scale, 0, 0)
        if (isOnTop && !changed.length) {
            for (const shape of added) drawShape(context, shape)
            return
        }
        const stale = changed.concat(added)
        if (stale.length > 40)
            this.redraw({ left: 0, top: 0, right: WIDTH, bottom: HEIGHT })
        else for (const shape of stale) this.redraw(boxOf(shape))
    }

    private redraw(box: Box) {
        const { context, scale } = this
        // whole pixels, or the edge of the box would show
        const left = Math.floor(box.left * scale) - 1
        const top = Math.floor(box.top * scale) - 1
        const width = Math.ceil(box.right * scale) + 1 - left
        const height = Math.ceil(box.bottom * scale) + 1 - top
        context.save()
        context.setTransform(1, 0, 0, 1, 0, 0)
        context.beginPath()
        context.rect(left, top, width, height)
        context.clip()
        context.clearRect(left, top, width, height)
        context.setTransform(scale, 0, 0, scale, 0, 0)
        this.shown.forEach((shape) => {
            const other = boxOf(shape)
            if (
                other.right * scale >= left &&
                other.left * scale <= left + width &&
                other.bottom * scale >= top &&
                other.top * scale <= top + height
            )
                drawShape(context, shape)
        })
        context.restore()
    }
}
