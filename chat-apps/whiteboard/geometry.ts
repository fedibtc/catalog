import { HEIGHT, MAX_POINTS, WIDTH } from "./state"

export interface Box {
    left: number
    top: number
    right: number
    bottom: number
}

const clamp = (value: number, min: number, max: number) =>
    Math.min(Math.max(value, min), max)

/** The nearest whole place on the board. */
export const onBoard = (x: number, y: number): [number, number] => [
    clamp(Math.round(x), 0, WIDTH),
    clamp(Math.round(y), 0, HEIGHT),
]

export function distanceToLine(
    x: number,
    y: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
): number {
    const dx = x2 - x1
    const dy = y2 - y1
    const length = dx * dx + dy * dy
    const along = length
        ? clamp(((x - x1) * dx + (y - y1) * dy) / length, 0, 1)
        : 0
    return Math.hypot(x - x1 - along * dx, y - y1 - along * dy)
}

/** Douglas-Peucker: drops the points that are within `slack` of the rest. */
function dropPoints(points: Array<number>, slack: number): Array<number> {
    const last = points.length / 2 - 1
    const keep = new Set([0, last])
    const parts = [[0, last]]
    for (let part = parts.pop(); part; part = parts.pop()) {
        const [from, to] = part
        let farthest = 0
        let distance = slack
        for (let at = from + 1; at < to; at++) {
            const off = distanceToLine(
                points[at * 2],
                points[at * 2 + 1],
                points[from * 2],
                points[from * 2 + 1],
                points[to * 2],
                points[to * 2 + 1],
            )
            if (off > distance) {
                distance = off
                farthest = at
            }
        }
        if (!farthest) continue
        keep.add(farthest)
        parts.push([from, farthest], [farthest, to])
    }
    return points.filter((_, index) => keep.has(index >> 1))
}

/** A pen's way with few, whole points that looks the same. */
export function simplify(points: Array<number>): Array<number> {
    let slack = 0.8
    let kept = dropPoints(points, slack)
    while (kept.length > MAX_POINTS * 2) {
        slack *= 2
        kept = dropPoints(kept, slack)
    }
    const whole: Array<number> = []
    for (let at = 0; at < kept.length; at += 2) {
        const [x, y] = onBoard(kept[at], kept[at + 1])
        if (
            at &&
            x === whole[whole.length - 2] &&
            y === whole[whole.length - 1]
        )
            continue
        whole.push(x, y)
    }
    return whole
}

/** The move nearest to `by` that fits a side in, or centres one too long. */
const fit = (by: number, start: number, end: number, size: number) =>
    end - start > size
        ? (size - start - end) / 2
        : clamp(by, -start, size - end)

/** The nearest move that has `box` on the board, also if it wasn't. */
export const keepOnBoard = (box: Box, byX: number, byY: number) => [
    fit(byX, box.left, box.right, WIDTH),
    fit(byY, box.top, box.bottom, HEIGHT),
]

/**
 * Lines of at most `max` characters. Counted, not measured, so that they break
 * at the same place on phones with different fonts.
 */
export function wrapText(text: string, max: number): Array<string> {
    const lines: Array<string> = []
    let line = ""
    for (const word of text.split(/\s+/)) {
        // a letter with its marks stays whole
        const letters = word.match(/\P{M}\p{M}*|\p{M}+/gu) ?? []
        if (line && line.length + 1 + word.length > max) {
            lines.push(line)
            line = ""
        } else if (line) line += " "
        for (const letter of letters) {
            if (line.length + letter.length > max && line) {
                lines.push(line)
                line = ""
            }
            line += letter
        }
    }
    if (line) lines.push(line)
    return lines
}
