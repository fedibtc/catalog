import type { Position, Rules, Side } from "../shared/match"

/** The radius of the ring, and of a marble in it */
export const RING = 500
export const RADIUS = 36
/** How long a step of the rolling takes */
export const STEP_MS = 1000 / 120
/** A shot with full power */
export const MAX_AIM = 1000
export const MARBLES = 5
const MIN_AIM = 60
/** After this many shots each, whoever has more marbles in the ring wins... */
const SHOTS = 8
/** ...and a tie goes on, one shot each, up to this many */
const MOST_SHOTS = 12
const MAX_STEPS = 1200
const MAX_SPEED = 11
const FRICTION = 0.05
const DRAG = 0.99
const BOUNCE = 0.96

export type Marble = { side: Side; x: number; y: number; isIn: boolean }

export type MarblesPosition = Position & {
    marbles: Marble[]
    shots: [number, number]
}

/** Which marble is flicked, and how far to each side */
export type MarblesMove = [index: number, dx: number, dy: number]

const START = [
    [-260, 200],
    [-130, 290],
    [0, 200],
    [130, 290],
    [260, 200],
] as const

export const marblesLeft = ({ marbles }: MarblesPosition, side: Side) =>
    marbles.filter((m) => m.isIn && m.side === side).length

/**
 * Rolls the marbles until they stop, and returns where they are after each
 * step. It uses only + - * / and the square root, which give exactly the same
 * on every phone.
 */
export function roll(start: Marble[], [index, dx, dy]: MarblesMove) {
    const marbles = start.map((m, i) => ({
        ...m,
        vx: i === index ? (dx / MAX_AIM) * MAX_SPEED : 0,
        vy: i === index ? (dy / MAX_AIM) * MAX_SPEED : 0,
    }))
    const steps: Marble[][] = []
    let isMoving = true
    while (isMoving && steps.length < MAX_STEPS) {
        isMoving = false
        for (const m of marbles) {
            if (!m.isIn || (m.vx === 0 && m.vy === 0)) continue
            m.x += m.vx
            m.y += m.vy
            const speed = Math.sqrt(m.vx * m.vx + m.vy * m.vy)
            const next = speed * DRAG - FRICTION
            if (next <= 0) {
                m.vx = m.vy = 0
            } else {
                m.vx = (m.vx / speed) * next
                m.vy = (m.vy / speed) * next
                isMoving = true
            }
            if (m.x * m.x + m.y * m.y > RING * RING) {
                m.isIn = false
                m.vx = m.vy = 0
            }
        }
        marbles.forEach((a, i) => {
            for (const b of marbles.slice(i + 1)) {
                if (!a.isIn || !b.isIn) continue
                const x = b.x - a.x
                const y = b.y - a.y
                const square = x * x + y * y
                if (square >= 4 * RADIUS * RADIUS || square === 0) continue
                const distance = Math.sqrt(square)
                const nx = x / distance
                const ny = y / distance
                const push = (2 * RADIUS - distance) / 2
                a.x -= nx * push
                a.y -= ny * push
                b.x += nx * push
                b.y += ny * push
                const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
                if (closing <= 0) continue
                const change = (closing * (1 + BOUNCE)) / 2
                a.vx -= change * nx
                a.vy -= change * ny
                b.vx += change * nx
                b.vy += change * ny
                isMoving = true
            }
        })
        steps.push(
            marbles.map(({ side, x, y, isIn }) => ({ side, x, y, isIn })),
        )
    }
    return steps
}

function isShot(position: MarblesPosition, move: unknown): move is MarblesMove {
    if (!Array.isArray(move) || move.length !== 3) return false
    if (!move.every(Number.isInteger)) return false
    const [index, dx, dy] = move as MarblesMove
    const marble = position.marbles[index]
    const power = dx * dx + dy * dy
    return (
        !!marble?.isIn &&
        marble.side === position.turn &&
        power >= MIN_AIM * MIN_AIM &&
        // an aim at full power, rounded to whole numbers
        power <= MAX_AIM * MAX_AIM
    )
}

export const marbles: Rules<MarblesPosition> = {
    start: () => ({
        marbles: ([0, 1] as const).flatMap((side) =>
            START.map(([x, y]) => ({
                side,
                x: side ? -x : x,
                y: side ? -y : y,
                isIn: true,
            })),
        ),
        turn: 0,
        shots: [0, 0],
        result: null,
    }),

    play(position, move) {
        if (position.result || !isShot(position, move)) return null
        const steps = roll(position.marbles, move)
        const next: MarblesPosition = {
            marbles: steps[steps.length - 1] as Marble[],
            turn: position.turn ? 0 : 1,
            shots: [...position.shots],
            result: null,
        }
        next.shots[position.turn]++
        const left: [number, number] = [
            marblesLeft(next, 0),
            marblesLeft(next, 1),
        ]
        const [first, second] = next.shots
        const isOver =
            !left[0] ||
            !left[1] ||
            (first === second &&
                (first >= MOST_SHOTS ||
                    (first >= SHOTS && left[0] !== left[1])))
        if (isOver)
            next.result = {
                winner: left[0] === left[1] ? null : left[0] > left[1] ? 0 : 1,
                reason: "marbles",
                points: left,
            }
        return next
    },
}
