/**
 * A match of two people who take turns, worked out from the updates that the
 * chat has of it. Anyone in the chat can send any update, so each phone checks
 * them all: one that the rules don't allow changes nothing.
 */
export type Side = 0 | 1

export type Result = {
    /** null for a draw */
    winner: Side | null
    /** Why, such as `checkmate`: a key of the game's texts */
    reason: string
    /** Both sides' points, where the reason names them */
    points?: [number, number]
}

export type Position = { turn: Side; result: Result | null }

export type Rules<P extends Position = Position> = {
    /** Whether the two can agree on a draw */
    canDraw?: boolean
    /** `setup` comes from the chat and can be anything */
    start(setup: unknown): P
    /** The next position, or null when `move` isn't allowed */
    play(position: P, move: unknown): P | null
}

/** What a page sends */
export type MatchUpdate =
    | { do: "setup"; game: number; setup: unknown }
    | { do: "join"; game: number }
    | {
          do: "move"
          game: number
          n: number
          move: unknown
          /** With the first move: whom it is against, and what was set up */
          against?: string
          setup?: unknown
      }
    | { do: "draw"; game: number; n: number }
    | { do: "resign"; game: number }
    | { do: "again"; game: number }

export type Match<P extends Position = Position> = {
    rules: Rules<P>
    /** Whoever started the app, or joined first where nobody knows who did, then
     *  the first who joined after that */
    people: string[]
    /** How many games came before this one */
    game: number
    setup: unknown
    /** The position before each move, and the one now */
    positions: P[]
    lastMove: unknown
    /** Who offered a draw at the current move or the one before */
    draws: Record<number, Partial<Record<Side, boolean>>>
    result: Result | null
    /** Updates that came before the ones they follow */
    waiting: { sender: string; update: Record<string, unknown> }[]
}

export function newMatch<P extends Position>(
    rules: Rules<P>,
    starter: string | undefined,
    setup: unknown,
): Match<P> {
    return {
        rules,
        people: starter ? [starter] : [],
        game: 0,
        setup,
        positions: [rules.start(setup)],
        lastMove: null,
        draws: {},
        result: null,
        waiting: [],
    }
}

export const movesIn = (match: Match) => match.positions.length - 1

export const positionOf = <P extends Position>(match: Match<P>) =>
    match.positions[match.positions.length - 1] as P

/** Who plays this side: people swap after each game */
export const personOn = (match: Match, side: Side): string | undefined =>
    match.people[(side + match.game) % 2]

export const sideOf = (match: Match, person: string): Side | undefined =>
    ([0, 1] as const).find((side) => personOn(match, side) === person)

/** Takes in an update. The order they come in does not matter. */
export function takeUpdate(match: Match, sender: string, update: unknown) {
    if (!update || typeof update !== "object") return
    match.waiting.push({ sender, update: update as Record<string, unknown> })
    const takeNext = () =>
        match.waiting.findIndex((next) =>
            apply(match, next.sender, next.update),
        )
    for (let i = takeNext(); i >= 0; i = takeNext()) match.waiting.splice(i, 1)
}

/** What the match becomes with an update, which it doesn't take in itself */
export function matchAfter<P extends Position>(
    match: Match<P>,
    sender: string,
    update: unknown,
): Match<P> {
    const { draws } = match
    const next = {
        ...match,
        people: [...match.people],
        positions: [...match.positions],
        draws: structuredClone(draws),
        waiting: [...match.waiting],
    }
    takeUpdate(next, sender, update)
    return next
}

function begin(match: Match, setup: unknown) {
    match.setup = setup
    match.positions = [match.rules.start(setup)]
    match.lastMove = null
    match.draws = {}
    match.result = null
}

function apply(
    match: Match,
    sender: string,
    update: Record<string, unknown>,
): boolean {
    const { people, rules } = match
    const starter = people[0]
    const moves = movesIn(match)
    if (update.game !== match.game) return false
    const isBeforeFirstMove = !match.game && !moves && !match.result

    if (update.do === "join") {
        if (people.length > 1 || people.includes(sender)) return false
        people.push(sender)
        return true
    }
    if (update.do === "setup") {
        if (sender !== starter || !isBeforeFirstMove) return false
        begin(match, update.setup)
        return true
    }

    // Two can join at once, and one phone may learn of them in another order
    // than the next: the starter's first move says whom it is against.
    const against = update.against as string
    const isAgainstAnother =
        isBeforeFirstMove &&
        sender === starter &&
        update.do === "move" &&
        people[1] !== against
    if (
        isAgainstAnother &&
        (against === starter ||
            !match.waiting.some(
                (w) =>
                    w.sender === against &&
                    w.update.do === "join" &&
                    w.update.game === 0,
            ))
    )
        return false

    const side = sideOf(match, sender)
    if (side === undefined || people.length < 2 || !isBeforeEnd(match, update))
        return false

    if (update.do === "move") {
        const position = positionOf(match)
        if (update.n !== moves || position.turn !== side) return false
        // The setup can come late, so the first move names it too
        if (
            moves === 0 &&
            JSON.stringify(update.setup) !== JSON.stringify(match.setup)
        )
            return false
        const next = rules.play(position, update.move)
        if (!next) return false
        if (isAgainstAnother) {
            people[1] = against
            // what the other one offered is not this one's
            delete match.draws[0]?.[1]
        }
        match.positions.push(next)
        match.lastMove = update.move
        match.result = next.result
        return true
    }
    if (update.do === "draw") {
        // An offer stands until its sender's opponent has moved. One move can
        // cross with the answer, and is taken back.
        const n = update.n
        if (!rules.canDraw || (n !== moves && (n !== moves - 1 || n < 0)))
            return false
        const offers = (match.draws[n] ||= {})
        offers[side] = true
        if (offers[0] && offers[1]) {
            match.positions.length = n + 1
            match.result = { winner: null, reason: "agreed" }
        }
        return true
    }
    if (update.do === "resign") {
        match.result = { winner: side ? 0 : 1, reason: "gaveUp" }
        return true
    }
    if (update.do === "again") {
        match.game++
        begin(match, match.setup)
        return true
    }
    return false
}

/** Only `again` comes after a game's end, and everything else before it */
const isBeforeEnd = (match: Match, update: Record<string, unknown>) =>
    (update.do === "again") === !!match.result
