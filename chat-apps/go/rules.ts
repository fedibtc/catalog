import type { Position, Rules, Side } from "../shared/match"

/** What White gets for playing second, with Chinese counting */
const KOMI = 7.5
export const GO_SIZES = [9, 13, 19]

const EMPTY = -1
type Point = Side | typeof EMPTY

export type GoPosition = Position & {
    size: number
    board: Point[]
    /** Every board so far, as none may come back */
    seen: string[]
    /** Passes in a row */
    passes: number
    /** Stones each side has taken */
    taken: [number, number]
    last: number | null
    /** After two passes: the stones that one side says are lost */
    dead: number[] | null
}

/**
 * `{ at }`, `{ pass: true }`, and after two passes `{ dead }` by whoever passed
 * first, answered with `{ ok }` by the other.
 */
export type GoMove =
    { at: number } | { pass: true } | { dead: number[] } | { ok: boolean }

type Board = Pick<GoPosition, "size" | "board">

const beside = ({ size }: Board, i: number) => {
    const x = i % size
    const points: number[] = []
    if (x > 0) points.push(i - 1)
    if (x < size - 1) points.push(i + 1)
    if (i >= size) points.push(i - size)
    if (i < size * (size - 1)) points.push(i + size)
    return points
}

/** The points joined to `i` that hold the same as it, and what they touch */
export function groupAt(position: Board, i: number) {
    const { board } = position
    const group = [i]
    const touches: number[] = []
    const seen: Record<number, true> = { [i]: true }
    // `group` grows meanwhile
    for (const g of group)
        for (const j of beside(position, g)) {
            if (seen[j]) continue
            seen[j] = true
            ;(board[j] === board[i] ? group : touches).push(j)
        }
    return { group, touches }
}

const canBreathe = (position: Board, i: number) =>
    groupAt(position, i).touches.some((j) => position.board[j] === EMPTY)

/** Who owns each point once the lost stones are off, and both sides' points */
export function countGo(position: Board, dead: number[]) {
    const board = position.board.map((point, i) =>
        dead.includes(i) ? EMPTY : point,
    )
    const owners = board.slice()
    const isDone: boolean[] = []
    board.forEach((point, i) => {
        if (point !== EMPTY || isDone[i]) return
        const { group, touches } = groupAt({ size: position.size, board }, i)
        const [owner = EMPTY] = touches.map((j) => board[j])
        const isOwned = touches.every((j) => board[j] === owner)
        for (const j of group) {
            isDone[j] = true
            if (isOwned) owners[j] = owner
        }
    })
    const points: [number, number] = [0, KOMI]
    for (const owner of owners) if (owner !== EMPTY) points[owner]++
    return { owners, points }
}

export const go: Rules<GoPosition> = {
    start(setup) {
        const wanted = (setup as { size?: unknown } | null)?.size
        const size = GO_SIZES.find((s) => s === wanted) ?? 9
        const board = Array<Point>(size * size).fill(EMPTY)
        return {
            size,
            board,
            turn: 0,
            seen: [board.join()],
            passes: 0,
            taken: [0, 0],
            last: null,
            dead: null,
            result: null,
        }
    },

    play(position, move) {
        if (position.result || !move || typeof move !== "object") return null
        const { at, pass, dead, ok } = move as Record<string, unknown>
        const { board, turn } = position
        const other: Side = turn ? 0 : 1
        const next: GoPosition = { ...position, turn: other, last: null }
        if (position.dead) {
            if (ok === true) {
                const { points } = countGo(position, position.dead)
                return {
                    ...next,
                    result: {
                        winner: points[0] > points[1] ? 0 : 1,
                        reason: "points",
                        points,
                    },
                }
            }
            // no agreement on the lost stones: the game goes on
            return ok === false ? { ...next, dead: null, passes: 0 } : null
        }
        if (position.passes === 2) {
            if (!Array.isArray(dead) || dead.length > board.length) return null
            const isStone = (i: unknown) =>
                Number.isInteger(i) && (board[i as number] ?? EMPTY) !== EMPTY
            return dead.every(isStone) ? { ...next, dead } : null
        }
        if (pass === true) return { ...next, passes: position.passes + 1 }
        if (!Number.isInteger(at) || board[at as number] !== EMPTY) return null

        const placed = at as number
        next.board = board.slice()
        next.board[placed] = turn
        let taken = 0
        for (const i of beside(position, placed)) {
            if (next.board[i] !== other || canBreathe(next, i)) continue
            const { group } = groupAt(next, i)
            for (const j of group) next.board[j] = EMPTY
            taken += group.length
        }
        if (!canBreathe(next, placed)) return null
        const look = next.board.join()
        if (position.seen.includes(look)) return null
        next.seen = [...position.seen, look]
        next.passes = 0
        next.taken = [...position.taken]
        next.taken[turn] += taken
        next.last = placed
        return next
    },
}
