import { type Side, movesIn } from "../shared/match"
import { element } from "../shared/page"
import { openTable, setUpTable } from "../shared/table"
import {
    MARBLES,
    MAX_AIM,
    type Marble,
    type MarblesMove,
    type MarblesPosition,
    RADIUS,
    RING,
    STEP_MS,
    marblesLeft,
    roll,
    marbles as rules,
} from "./rules"
import strings from "./strings.json"

const texts = setUpTable(
    strings,
    "main{display:block}canvas{display:block;width:100%;height:100%;touch-action:none}",
)
const { text } = texts

const COLORS: [string, string] = ["#2f6bff", "#ff8a1f"]
/** Half of what the canvas shows: the ring with some room around it */
const VIEW = RING + 60
/** How far to pull a marble back for a shot with full power */
const FULL_PULL = 260
/** A shorter pull is no shot, so that the user can change their mind */
const MIN_PULL = 80
const FADE_MS = 500
/** How long the line of a shot is, next to the shot's power */
const AIM_LENGTH = 0.42

type Aim = { index: number; x: number; y: number; move: MarblesMove | null }

const canvas = element("canvas", { role: "img" })
const context = canvas.getContext("2d") as CanvasRenderingContext2D

/** The marbles as drawn, which follow the position once a shot has rolled */
let shown: Marble[] | null = null
/** Shots still to be shown, each as the marbles after each step */
let rolling: Marble[][][] = []
let rollingSince: number | null = null
/** Marbles that just left the ring */
let fading: { marble: Marble; since: number }[] = []
let aim: Aim | null = null
/** The user's shot, which rolls before the chat has it */
let early: string | null = null

/** Shows the position as it is */
function stopRolling() {
    shown = null
    rolling = []
    rollingSince = null
    early = null
}

const table = openTable<MarblesPosition, keyof typeof strings.en>({
    rules,
    colors: COLORS,
    texts,
    board: canvas,
    boardName: "marbles-ring",
    describeSide(position, side) {
        const left = marblesLeft(position, side)
        return "●".repeat(left) + "○".repeat(MARBLES - left)
    },
    describeTurn: ({ canMove, position, mySide }) =>
        canMove && mySide !== undefined && !position.shots[mySide]
            ? text("pull-marble")
            : null,
    onNewPosition({ match }, isReplay) {
        if (isReplay) return stopRolling()
        const isEarly = early === JSON.stringify(match.lastMove)
        early = null
        if (isEarly) return
        const before = match.positions[movesIn(match) - 1]
        if (before)
            rolling.push(roll(before.marbles, match.lastMove as MarblesMove))
        else stopRolling()
    },
    drawBoard({ canMove }) {
        // The shot did not reach the chat: it is the user's turn again
        if (early === null || !canMove) return
        stopRolling()
    },
})

/** The second player sees the ring turned: one's own marbles are below */
const turned = () => (table.mySide === 1 ? -1 : 1)
const mayShoot = () => table.canMove && !rolling.length && early === null

function pointIn(event: PointerEvent) {
    const box = canvas.getBoundingClientRect()
    const unit = ((2 * VIEW) / Math.min(box.width, box.height)) * turned()
    return {
        x: (event.clientX - box.left - box.width / 2) * unit,
        y: (event.clientY - box.top - box.height / 2) * unit,
    }
}

canvas.onpointerdown = (event) => {
    if (!mayShoot()) return
    const { x, y } = pointIn(event)
    const [nearest] = table.position.marbles
        .map((marble, index) => ({
            ...marble,
            index,
            distance: Math.hypot(marble.x - x, marble.y - y),
        }))
        .filter(
            ({ isIn, side, distance }) =>
                isIn && side === table.mySide && distance < RADIUS * 2.2,
        )
        .sort((a, b) => a.distance - b.distance)
    if (!nearest) return
    aim = { index: nearest.index, x, y, move: null }
    canvas.setPointerCapture(event.pointerId)
}
canvas.onpointermove = (event) => {
    if (!aim) return
    const { x, y } = pointIn(event)
    const dx = ((aim.x - x) / FULL_PULL) * MAX_AIM
    const dy = ((aim.y - y) / FULL_PULL) * MAX_AIM
    const power = Math.hypot(dx, dy)
    const scale = power > MAX_AIM ? MAX_AIM / power : 1
    aim.move =
        power < MIN_PULL
            ? null
            : [aim.index, Math.trunc(dx * scale), Math.trunc(dy * scale)]
}
canvas.onpointercancel = () => (aim = null)
canvas.onpointerup = () => {
    const move = aim?.move
    aim = null
    if (!move || !mayShoot()) return
    rolling.push(roll(table.position.marbles, move))
    early = JSON.stringify(move)
    table.move(move)
}

function advance(now: number) {
    if (!rolling.length) return
    rollingSince ??= now
    const steps = rolling[0]
    const step = Math.floor((now - rollingSince) / STEP_MS)
    const next = steps[Math.min(step, steps.length - 1)]
    next.forEach((marble, i) => {
        const before = shown?.[i]
        if (before?.isIn && !marble.isIn) fading.push({ marble, since: now })
    })
    shown = next
    if (step < steps.length) return
    rolling.shift()
    rollingSince = null
}

function circle(x: number, y: number, radius: number) {
    context.beginPath()
    context.arc(x, y, radius, 0, 2 * Math.PI)
}

function drawMarble(x: number, y: number, side: Side, visible = 1) {
    const size = 0.6 + 0.4 * visible
    context.globalAlpha = visible
    circle(x, y, RADIUS * size)
    context.fillStyle = COLORS[side]
    context.fill()
    // The light comes from the top left, whichever way the ring is turned
    circle(x - 11 * turned(), y - 12 * turned(), 9 * size)
    context.fillStyle = "#ffffffb0"
    context.fill()
    if (side) {
        // A second sign, for people who can't tell the two colours apart
        circle(x, y, 20 * size)
        context.lineWidth = 5
        context.strokeStyle = "#ffffff90"
        context.stroke()
    }
    context.globalAlpha = 1
}

/** One of the chat's colours, which can change while the app is open */
const colorOf = (name: string) =>
    getComputedStyle(document.documentElement).getPropertyValue(`--${name}`)

function drawAim({ x, y }: Marble, [, dx, dy]: MarblesMove) {
    const endX = x + dx * AIM_LENGTH
    const endY = y + dy * AIM_LENGTH
    context.setLineDash([14, 12])
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(endX, endY)
    context.lineWidth = 9
    context.strokeStyle = colorOf("text")
    context.stroke()
    context.setLineDash([])
    circle(endX, endY, 13)
    context.fillStyle = colorOf("text")
    context.fill()
}

function drawFrame(now: number) {
    requestAnimationFrame(drawFrame)
    advance(now)
    const box = canvas.getBoundingClientRect()
    const width = Math.round(box.width * window.devicePixelRatio)
    const height = Math.round(box.height * window.devicePixelRatio)
    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
    }
    const scale = (Math.min(width, height) / (2 * VIEW)) * turned()
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, width, height)
    context.setTransform(scale, 0, 0, scale, width / 2, height / 2)

    circle(0, 0, RING)
    context.fillStyle = colorOf("fill")
    context.fill()
    context.lineWidth = 8
    context.strokeStyle = colorOf("text")
    context.stroke()

    const marbles = shown ?? table.position.marbles
    marbles.forEach(({ x, y, side, isIn }, i) => {
        if (!isIn) return
        const canFlick =
            mayShoot() && side === table.mySide && (!aim || aim.index === i)
        if (canFlick) {
            circle(x, y, RADIUS + 10 + (aim ? 0 : 3 * Math.sin(now / 250)))
            context.lineWidth = 5
            context.strokeStyle = COLORS[side] + "80"
            context.stroke()
        }
        drawMarble(x, y, side)
    })
    fading = fading.filter(({ since }) => now - since < FADE_MS)
    for (const { marble, since } of fading) {
        const { x, y, side } = marble
        drawMarble(x, y, side, 1 - (now - since) / FADE_MS)
    }
    if (aim?.move) drawAim(marbles[aim.index], aim.move)
}
requestAnimationFrame(drawFrame)
