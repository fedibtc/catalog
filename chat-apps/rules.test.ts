import { describe, expect, it } from "bun:test"
import { chess } from "./chess/rules"
import { type GoPosition, countGo, go } from "./go/rules"
import {
    type MarblesPosition,
    RING,
    marbles,
    marblesLeft,
} from "./marbles/rules"
import {
    type Match,
    type Position,
    type Rules,
    matchAfter,
    movesIn,
    newMatch,
    positionOf,
    takeUpdate,
} from "./shared/match"

const ANA = "@ana:x"
const BEN = "@ben:x"
const CARL = "@carl:x"

/** Plays `moves` and returns the last position */
function playAll<P extends Position>(
    rules: Rules<P>,
    moves: unknown[],
    setup: unknown = {},
): P {
    return moves.reduce<P>((position, move) => {
        const next = rules.play(position, move)
        if (!next) throw new Error(`refused ${JSON.stringify(move)}`)
        return next
    }, rules.start(setup))
}

describe("a match", () => {
    const e4 = { from: "e2", to: "e4" }
    const e5 = { from: "e7", to: "e5" }
    const join = { do: "join", game: 0 }
    const move = (n: number, value: unknown, rest = {}) => ({
        do: "move",
        game: 0,
        n,
        move: value,
        ...(n ? {} : { against: BEN, setup: {} }),
        ...rest,
    })
    const play = (updates: [string, unknown][]) => {
        const match = newMatch(chess, ANA, {})
        for (const [sender, update] of updates)
            takeUpdate(match, sender, update)
        return match
    }
    const permutations = <T>(items: T[]): T[][] =>
        items.length < 2
            ? [items]
            : items.flatMap((item, i) =>
                  permutations([
                      ...items.slice(0, i),
                      ...items.slice(i + 1),
                  ]).map((rest) => [item, ...rest]),
              )

    it("comes out the same whatever order the updates come in", () => {
        const updates: [string, unknown][] = [
            [BEN, join],
            [ANA, move(0, e4)],
            [BEN, move(1, e5)],
            [ANA, { do: "resign", game: 0 }],
            [BEN, { do: "again", game: 0 }],
        ]
        const inOrder = play(updates)
        expect(inOrder.game).toBe(1)
        // the moves are numbered; giving up is not
        for (const order of permutations(updates.slice(0, 3)))
            expect(positionOf(play(order)).turn).toBe(0)
    })

    it("has one opponent, whom the first move names when two join at once", () => {
        const match = play([
            [CARL, join],
            [BEN, join],
            [ANA, move(0, e4)],
            [CARL, move(1, e5)],
            [BEN, move(1, e5)],
        ])
        expect(match.people).toEqual([ANA, BEN])
        expect(movesIn(match)).toBe(2)
        // but nobody who has not joined
        expect(
            movesIn(
                play([
                    [CARL, join],
                    [ANA, move(0, e4)],
                ]),
            ),
        ).toBe(0)
    })

    it.each<[string, [string, unknown][]]>([
        [
            "a move that is not allowed",
            [
                [CARL, join],
                [ANA, move(0, e5, { against: CARL })],
            ],
        ],
        [
            "a join in another game",
            [
                [CARL, { do: "join", game: 1 }],
                [ANA, move(0, e4, { against: CARL })],
            ],
        ],
    ])("keeps its opponent after %s", (_, updates) => {
        const match = play([[BEN, join], ...updates])
        expect(match.people).toEqual([ANA, BEN])
        expect(movesIn(match)).toBe(0)
    })

    it.each<[string, [string, unknown]]>([
        ["someone who only watches", [CARL, move(1, e5)]],
        ["the one whose turn it is not", [ANA, move(1, e5)]],
        ["a move the rules forbid", [BEN, move(1, { from: "e7", to: "e2" })]],
        ["a move out of turn", [BEN, move(7, e5)]],
        ["an update of another game", [BEN, move(1, e5, { game: 3 })]],
        ["someone else giving up", [CARL, { do: "resign", game: 0 }]],
        ["a new setup during the game", [ANA, { do: "setup", game: 0 }]],
        ["no update at all", [BEN, "e5"]],
        ["an update without what it needs", [BEN, { do: "move", game: 0 }]],
    ])("is not changed by %s", (_, update) => {
        const match = play([[BEN, join], [ANA, move(0, e4)], update])
        expect(movesIn(match)).toBe(1)
        expect(match.result).toBeNull()
        expect(match.game).toBe(0)
    })

    describe("a draw", () => {
        const start: [string, unknown][] = [
            [BEN, join],
            [ANA, move(0, e4)],
        ]
        const draw = (n: number) => ({ do: "draw", game: 0, n })
        const isDraw = (match: Match) => match.result?.reason === "agreed"

        it("needs both", () => {
            expect(isDraw(play([...start, [ANA, draw(1)]]))).toBe(false)
            expect(
                isDraw(play([...start, [ANA, draw(1)], [BEN, draw(1)]])),
            ).toBe(true)
        })

        it("takes back a move that crossed with the answer", () => {
            const match = play([
                [BEN, join],
                [ANA, draw(0)],
                [ANA, move(0, e4)],
                [BEN, draw(0)],
            ])
            expect(isDraw(match)).toBe(true)
            expect(movesIn(match)).toBe(0)
        })

        it("is not offered by one who came too late", () => {
            const match = play([
                [CARL, join],
                [CARL, draw(0)],
                [BEN, join],
                [ANA, move(0, e4)],
                [ANA, draw(0)],
            ])
            expect(match.people).toEqual([ANA, BEN])
            expect(match.result).toBeNull()
        })

        it("comes after the start, and only where the rules have one", () => {
            const none = play([
                [BEN, join],
                [ANA, draw(-1)],
                [BEN, draw(-1)],
            ])
            expect(none.result).toBeNull()
            const match = newMatch(go, ANA, {})
            takeUpdate(match, BEN, join)
            for (const person of [ANA, BEN]) takeUpdate(match, person, draw(0))
            expect(match.result).toBeNull()
        })

        it("cannot be had later from an offer long gone", () => {
            const match = play([
                ...start,
                [ANA, draw(1)],
                [BEN, move(1, e5)],
                [ANA, move(2, { from: "d2", to: "d4" })],
                [BEN, draw(1)],
            ])
            expect(match.result).toBeNull()
        })
    })

    it("starts with the first who joins where nobody knows who started", () => {
        const match = newMatch(chess, undefined, {})
        for (const person of [ANA, ANA, BEN, CARL])
            takeUpdate(match, person, join)
        expect(match.people).toEqual([ANA, BEN])
    })

    it("can be looked at one update ahead without a change to it", () => {
        const match = play([[BEN, join]])
        const next = matchAfter(match, ANA, move(0, e4))
        expect([movesIn(match), movesIn(next)]).toEqual([0, 1])
        expect(match.waiting).toEqual([])
        const offered = matchAfter(next, BEN, { do: "draw", game: 0, n: 1 })
        expect(offered.draws[1]).toEqual({ 1: true })
        expect(next.draws[1]).toBeUndefined()
    })
})

describe("chess", () => {
    const line = (squares: string) =>
        squares.split(" ").map((move) => ({
            from: move.slice(0, 2),
            to: move.slice(2, 4),
            promotion: move[4],
        }))
    const resultOf = (squares: string) => playAll(chess, line(squares)).result

    it("ends with checkmate, for the one who moved", () => {
        expect(resultOf("f2f3 e7e5 g2g4 d8h4")).toEqual({
            winner: 1,
            reason: "checkmate",
        })
    })

    it("ends in a draw once a position came up three times", () => {
        expect(resultOf("g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8")).toEqual({
            winner: null,
            reason: "repetition",
        })
    })

    it("ends in a draw without a move left", () => {
        expect(
            resultOf(
                "e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6",
            ),
        ).toEqual({ winner: null, reason: "stalemate" })
    })

    it("lets a pawn become what was asked for", () => {
        const { fen } = playAll(
            chess,
            line("a2a4 b7b5 a4b5 a7a6 b5a6 h7h6 a6a7 h6h5 a7b8n"),
        )
        expect(fen).toMatch(/^rNbqkbnr\//)
    })
})

describe("go", () => {
    const at = (...points: number[]) => points.map((i) => ({ at: i }))
    const pass = { pass: true }

    it("takes stones that touch no free point", () => {
        // black around the white stone in the corner
        const position = playAll(go, at(1, 0, 9))
        expect(position.board[0]).toBe(-1)
        expect(position.taken).toEqual([1, 0])
    })

    it("forbids a stone with no free point, unless it takes some", () => {
        const position = playAll(go, [...at(1, 40, 9), pass])
        expect(go.play({ ...position, turn: 1 }, { at: 0 })).toBeNull()
        expect(go.play(position, { at: 0 })).not.toBeNull()
    })

    it("forbids a board that was there before", () => {
        // . B W .
        // B W . W
        // . B W .
        const ko = playAll(go, at(1, 2, 9, 12, 19, 20, 40, 10))
        const taken = go.play(ko, { at: 11 }) as GoPosition
        expect(taken.board[10]).toBe(-1)
        expect(go.play(taken, { at: 10 })).toBeNull()
        // after a move elsewhere it is allowed
        const later = playAll({ ...go, start: () => taken }, at(50, 60, 10))
        expect(later.board[11]).toBe(-1)
    })

    it("counts stones and what they enclose once both agree", () => {
        // black has the second column and so the first, white the rest
        const wall = Array.from({ length: 9 }, (_, y) => [y * 9 + 1, y * 9 + 2])
        const position = playAll(go, [...at(...wall.flat()), pass, pass])
        expect(countGo(position, []).points).toEqual([18, 63 + 7.5])
        const marked = go.play(position, { dead: [] }) as GoPosition
        expect(go.play(marked, { ok: true })?.result).toEqual({
            winner: 1,
            reason: "points",
            points: [18, 70.5],
        })
        // no agreement: they play on
        expect(go.play(marked, { ok: false })).toMatchObject({
            passes: 0,
            dead: null,
            result: null,
        })
    })

    it("counts lost stones for the other side", () => {
        const position = playAll(go, [...at(40, 0), pass, pass])
        expect(countGo(position, []).points).toEqual([1, 8.5])
        expect(countGo(position, [0]).points).toEqual([81, 7.5])
    })

    it("refuses lost stones where there are none", () => {
        const position = playAll(go, [...at(40), pass, pass])
        for (const dead of [[0], [40, "a"], "all", [1.5]])
            expect(go.play(position, { dead })).toBeNull()
    })

    it.each([
        [{ size: 13 }, 13],
        [{ size: 1e9 }, 9],
        [null, 9],
    ])("starts from %j with %i lines", (setup, size) => {
        expect(go.start(setup).size).toBe(size)
    })
})

describe("marbles", () => {
    it("knocks out what it hits, and is the same each time", () => {
        const start = marbles.start({})
        // one marble stands between another and the edge
        const near: MarblesPosition = {
            ...start,
            marbles: start.marbles.map((m, i) =>
                i === 5
                    ? { ...m, x: 0, y: -470 }
                    : i === 2
                      ? { ...m, y: -300 }
                      : { ...m, isIn: i < 7 },
            ),
        }
        const position = marbles.play(near, [2, 0, -1000]) as MarblesPosition
        expect(marblesLeft(near, 1)).toBe(2)
        expect(marblesLeft(position, 1)).toBe(1)
        expect(marblesLeft(position, 0)).toBe(5)
        expect(marbles.play(near, [2, 0, -1000])).toEqual(position)
        for (const { x, y, isIn } of position.marbles.slice(0, 7))
            expect(x * x + y * y <= RING * RING).toBe(isIn)
    })

    it.each([
        ["of the other side", [5, 0, 500]],
        ["too weak", [0, 10, 10]],
        ["too strong", [0, 1000, 1000]],
        ["with a part of a unit", [0, 0.5, 500]],
        ["of no marble", [11, 0, 500]],
        ["that is none", { index: 0 }],
    ])("refuses a shot %s", (_, move) => {
        expect(marbles.play(marbles.start({}), move)).toBeNull()
    })

    it("is won by whoever has marbles left", () => {
        const start = marbles.start({})
        const position: MarblesPosition = {
            ...start,
            marbles: start.marbles.map((m, i) => ({
                ...m,
                isIn: i === 0 || i === 2,
            })),
            turn: 1,
        }
        // one side has none: the last shot ends it
        const last = {
            ...position,
            marbles: [
                ...position.marbles.slice(0, 5),
                { side: 1 as const, x: 0, y: -490, isIn: true },
            ],
        }
        expect(marbles.play(last, [5, 0, -500])?.result).toEqual({
            winner: 0,
            reason: "marbles",
            points: [2, 0],
        })
    })
})
