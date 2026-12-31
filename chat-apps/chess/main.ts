import type { PieceSymbol, Square } from "chess.js"

import type { Side } from "../shared/match"
import { element } from "../shared/page"
import { type Table, openTable, setUpTable } from "../shared/table"
import { type ChessPosition, chess, chessBoard } from "./rules"
import strings from "./strings.json"

/** Drawn in a square of 24 */
const SHAPES: Record<PieceSymbol, string> = {
    p: '<circle cx="12" cy="7.5" r="3.5"/><path d="M9.5 11h5l1.5 7H8z"/><path d="M6 18h12v3H6z"/>',
    r: '<path d="M6 4h3v2h1.7V4h2.6v2H15V4h3v5l-2 1.5V18H8v-7.5L6 9z"/><path d="M5 18h14v3H5z"/>',
    n: '<path d="M8 18c0-4 3.5-5 3.5-8L8 12.5 5.5 11 9 5.5V3l3 2c4 .5 6 4 6 8v5z"/><path d="M6 18h13v3H6z"/>',
    b: '<circle cx="12" cy="3.8" r="1.5"/><path d="M12 5.3c4 3 5 5.7 4 8.2L14.5 18h-5L8 13.5c-1-2.5 0-5.2 4-8.2z"/><path d="M12 8.5v4M10 10.5h4" fill="none"/><path d="M6 18h12v3H6z"/>',
    q: '<path d="M4 7l4 5 1.2-7L12 11l2.8-6L16 12l4-5-2.5 11h-11z"/><circle cx="4" cy="6" r="1.2"/><circle cx="9.2" cy="4" r="1.2"/><circle cx="14.8" cy="4" r="1.2"/><circle cx="20" cy="6" r="1.2"/><path d="M5.5 18h13v3h-13z"/>',
    k: '<path d="M12 1.5v5M10 3.5h4" fill="none" style="stroke:#0b1013"/><path d="M12 7c1-1.5 7-2 7 2.5 0 3-2.5 4.5-3 8.5H8c-.5-4-3-5.5-3-8.5C5 5 11 5.5 12 7z"/><path d="M6 18h12v3H6z"/>',
}
const NAMES = {
    p: "pawn",
    r: "rook",
    n: "knight",
    b: "bishop",
    q: "queen",
    k: "king",
} as const
const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const COLORS = ["w", "b"] as const
const COLOR_NAMES = { w: "white", b: "black" } as const

const texts = setUpTable(
    strings,
    `
.board{direction:ltr;width:min(100cqw,100cqh);height:min(100cqw,100cqh);display:grid;grid-template:repeat(8,1fr)/repeat(8,1fr)}
:where(.board) button{all:unset;position:relative;display:grid;place-items:center;cursor:pointer}
.light{background:#eef1f4}.dark{background:#9db4cc}
.last{box-shadow:inset 0 0 0 100px #ffd54a66}
.picked{box-shadow:inset 0 0 0 100px #0277f255}
.checked{box-shadow:inset 0 0 0 100px #e00a0077}
.board svg{width:84%;height:84%;stroke-width:1.4;stroke-linejoin:round;stroke-linecap:round}
.w svg{fill:#fff;stroke:#0b1013}.b svg{fill:#0b1013;stroke:#0b1013}.b [fill=none]{stroke:#fff}
.target::after{content:'';position:absolute;width:28%;height:28%;border-radius:50%;background:#0b101366}
.target.w::after,.target.b::after{width:88%;height:88%;background:none;border:4px solid #0b101366;box-sizing:border-box}
.board button:focus-visible{outline:3px solid #0277f2;outline-offset:-3px}
`,
)
const { text } = texts

const board = element("div", { class: "board" })
/** The square of the piece the user has picked up */
let from: Square | null = null
/** A pawn's last move, until the user says what it becomes */
let promotion: { from: Square; to: Square } | null = null

function drawBoard(table: Table<ChessPosition>) {
    const { position, mySide } = table
    const now = chessBoard(position)
    const targets =
        from && table.canMove
            ? now.moves({ square: from, verbose: true }).map((m) => m.to)
            : []
    const squares = Array.from({ length: 64 }, (_, i) => {
        const place = mySide === 1 ? 63 - i : i
        const row = Math.floor(place / 8)
        const square = ("abcdefgh"[place % 8] + (8 - row)) as Square
        const piece = now.get(square)
        const isTarget = targets.includes(square)
        const isChecked =
            piece?.type === "k" && piece.color === now.turn() && now.inCheck()
        const button = element("button", {
            class: [
                (place + row) % 2 ? "dark" : "light",
                piece?.color,
                position.last?.includes(square) && "last",
                from === square && "picked",
                isTarget && "target",
                isChecked && "checked",
            ]
                .filter(Boolean)
                .join(" "),
            "aria-label": piece
                ? `${square}, ${text(COLOR_NAMES[piece.color])}, ${text(NAMES[piece.type])}`
                : square,
            onclick() {
                if (!table.canMove || promotion) return
                if (from && isTarget) {
                    const move = { from, to: square }
                    const isPromotion =
                        now.get(from)?.type === "p" && /[18]$/.test(square)
                    from = null
                    if (isPromotion) promotion = move
                    else table.move(move)
                } else {
                    const isMine = piece?.color === COLORS[position.turn]
                    from = isMine && from !== square ? square : null
                }
                table.draw()
            },
        })
        // The shapes are this file's own
        if (piece)
            button.innerHTML = `<svg viewBox="0 0 24 24">${SHAPES[piece.type]}</svg>`
        return button
    })
    board.replaceChildren(...squares)
}

/** How many pawns more this side's pieces are worth */
const leadOf = (position: ChessPosition, side: Side) =>
    chessBoard(position)
        .board()
        .reduce(
            (sum, row) =>
                row.reduce(
                    (n, piece) =>
                        !piece
                            ? n
                            : piece.color === COLORS[side]
                              ? n + WORTH[piece.type]
                              : n - WORTH[piece.type],
                    sum,
                ),
            0,
        )

openTable<ChessPosition, keyof typeof strings.en>({
    rules: chess,
    colors: ["#ffffff", "#0b1013"],
    board,
    drawBoard,
    onNewPosition() {
        from = null
        promotion = null
    },
    describeSide(position, side) {
        const lead = leadOf(position, side)
        const color = text(COLOR_NAMES[COLORS[side]])
        return lead > 0 ? `${color} +${lead}` : color
    },
    describeTurn({ position, canMove }) {
        if (promotion) return text("promote-pawn")
        return canMove && chessBoard(position).inCheck()
            ? text("in-check")
            : null
    },
    buttons(table) {
        const move = promotion
        if (!move) return []
        return (["q", "r", "b", "n"] as const).map((piece) => ({
            label: text(NAMES[piece]),
            onPress: () => {
                promotion = null
                table.move({ ...move, promotion: piece })
            },
        }))
    },
    texts,
})
