import type { Side } from "../shared/match"
import { type Table, openTable, setUpTable } from "../shared/table"
import { GO_SIZES, type GoPosition, countGo, go, groupAt } from "./rules"
import strings from "./strings.json"

const texts = setUpTable(
    strings,
    "main svg{width:min(100cqw,100cqh);height:min(100cqw,100cqh);fill:#000;stroke:none;touch-action:manipulation}",
)
const { text } = texts

const STONES: [string, string] = ["#0b1013", "#ffffff"]
const LINES = "#7a5c26"

const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
svg.setAttribute("role", "img")

const shape = (tag: string, props: Record<string, string | number>) => {
    const element = document.createElementNS("http://www.w3.org/2000/svg", tag)
    for (const [name, value] of Object.entries(props))
        element.setAttribute(name, String(value))
    return element
}

/** The point the user is about to play */
let chosen: number | null = null
/** The stones the user says are lost */
let lost: number[] = []

const isMarking = (p: GoPosition) => p.passes === 2 && !p.dead

function dotsOf(size: number) {
    const far = size < 13 ? 2 : 3
    const middle = (size - 1) / 2
    const lines =
        size < 19 ? [far, size - 1 - far] : [far, middle, size - 1 - far]
    const dots = lines.flatMap((x) => lines.map((y) => [x, y]))
    return size < 19 ? [...dots, [middle, middle]] : dots
}

function drawBoard(table: Table<GoPosition>) {
    const { position } = table
    const { size, board, last } = position
    const out = position.dead ?? (isMarking(position) ? lost : [])
    const owners =
        position.dead || isMarking(position)
            ? countGo(position, out).owners
            : null
    const at = (i: number) => ({ cx: i % size, cy: Math.floor(i / size) })
    const stone = (i: number, side: Side, props = {}) =>
        shape("circle", {
            ...at(i),
            r: 0.47,
            fill: STONES[side],
            stroke: STONES[0],
            "stroke-width": 0.04,
            ...props,
        })

    svg.setAttribute("viewBox", `-1 -1 ${size + 1} ${size + 1}`)
    const lines = board
        .slice(0, size)
        .map((_, i) => `M0 ${i}H${size - 1}M${i} 0V${size - 1}`)
    svg.replaceChildren(
        shape("rect", {
            x: -1,
            y: -1,
            width: size + 1,
            height: size + 1,
            fill: "#f2d9a6",
        }),
        shape("path", {
            d: lines.join(""),
            stroke: LINES,
            "stroke-width": 0.04,
        }),
        ...dotsOf(size).map(([cx, cy]) =>
            shape("circle", { cx, cy, r: 0.1, fill: LINES }),
        ),
    )
    board.forEach((side, i) => {
        const isOut = out.includes(i)
        if (side !== -1)
            svg.append(stone(i, side, isOut ? { opacity: 0.35 } : {}))
        const owner = owners?.[i] ?? -1
        if (owner !== -1 && (side === -1 || isOut)) {
            const { cx, cy } = at(i)
            svg.append(
                shape("rect", {
                    x: cx - 0.15,
                    y: cy - 0.15,
                    width: 0.3,
                    height: 0.3,
                    fill: STONES[owner],
                    stroke: STONES[0],
                    "stroke-width": 0.03,
                }),
            )
        }
    })
    if (last !== null)
        svg.append(
            shape("circle", {
                ...at(last),
                r: 0.2,
                fill: "none",
                stroke: STONES[board[last] ? 0 : 1],
                "stroke-width": 0.08,
            }),
        )
    if (chosen !== null && table.canMove)
        svg.append(stone(chosen, position.turn, { opacity: 0.6 }))

    svg.onclick = (event) => {
        if (!table.canMove || position.dead) return
        const box = svg.getBoundingClientRect()
        const lineAt = (offset: number, length: number) =>
            Math.round((offset / length) * (size + 1) - 1)
        const x = lineAt(event.clientX - box.left, box.width)
        const y = lineAt(event.clientY - box.top, box.height)
        if (x < 0 || y < 0 || x >= size || y >= size) return
        const i = y * size + x
        if (isMarking(position)) {
            if (board[i] === -1) return
            const { group } = groupAt(position, i)
            lost = lost.includes(i)
                ? lost.filter((j) => !group.includes(j))
                : [...lost, ...group]
        } else chosen = go.play(position, { at: i }) ? i : null
        table.draw()
    }
}

openTable<GoPosition, keyof typeof strings.en>({
    rules: go,
    colors: STONES,
    texts,
    board: svg,
    boardName: "go-board",
    drawBoard,
    onNewPosition() {
        chosen = null
        lost = []
    },
    describeSide: (position, side) =>
        position.dead
            ? text("score", {
                  points: countGo(position, position.dead).points[side],
              })
            : text("stones-taken", { stones: position.taken[side] }),
    describeTurn({ position, mySide }, opponent) {
        const isMine = position.turn === mySide
        if (position.dead)
            return isMine
                ? text("is-count-right")
                : text("they-check-count", { name: opponent })
        if (isMarking(position))
            return isMine
                ? text("mark-lost-stones")
                : text("they-mark-lost-stones", { name: opponent })
        return position.passes && isMine
            ? text("they-passed", { name: opponent })
            : null
    },
    setups: (position) =>
        GO_SIZES.map((size) => ({
            label: `${size} × ${size}`,
            isPrimary: size === position.size,
            setup: { size },
        })),
    buttons(table) {
        const { position } = table
        if (position.dead)
            return [
                {
                    label: text("count-is-right"),
                    isPrimary: true,
                    onPress: () => table.move({ ok: true }),
                },
                {
                    label: text("play-on"),
                    onPress: () => table.move({ ok: false }),
                },
            ]
        if (isMarking(position))
            return [
                {
                    label: text("count"),
                    isPrimary: true,
                    onPress: () => table.move({ dead: lost }),
                },
            ]
        const at = chosen
        return at === null
            ? [
                  {
                      label: text("pass"),
                      onPress: () => table.move({ pass: true }),
                  },
              ]
            : [
                  {
                      label: text("play-here"),
                      isPrimary: true,
                      onPress: () => table.move({ at }),
                  },
              ]
    },
})
