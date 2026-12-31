import { cleanText, isRecord } from "./clean"
import {
    type Match,
    type MatchUpdate,
    type Position,
    type Result,
    type Rules,
    type Side,
    matchAfter,
    movesIn,
    newMatch,
    personOn,
    positionOf,
    sideOf,
    takeUpdate,
} from "./match"
import { element, setUpPage } from "./page"
import tableStrings from "./table-strings.json"
import { css } from "./table-style"

/** How long to wait for a sent update to come back from the chat */
const SEND_TIMEOUT_MS = 8000

export type Table<P extends Position> = {
    readonly match: Match<P>
    readonly position: P
    /** The user's side; undefined for one who watches */
    readonly mySide: Side | undefined
    readonly canMove: boolean
    move(move: unknown): void
    draw(): void
}

type Button = {
    label: string
    onPress: () => void
    isPrimary?: boolean
}

type Texts<Key extends string> = { en: Record<Key, string> } & Record<
    string,
    Record<Key, string>
>

type Text<Key extends string> = (
    key: Key | keyof typeof tableStrings.en,
    values?: Record<string, string | number>,
) => string

/** Styles the page, and gives the game's own texts and those of every match */
export function setUpTable<Key extends string>(
    own: Texts<Key>,
    gameCss: string,
) {
    const strings = { en: { ...tableStrings.en, ...own.en } } as Texts<
        Key | keyof typeof tableStrings.en
    >
    for (const [language, texts] of Object.entries(tableStrings))
        Object.assign(strings, { [language]: { ...texts, ...own[language] } })
    const { t, updateLanguage } = setUpPage(
        window.webxdc,
        strings,
        css + gameCss,
    )
    return { text: t as Text<Key>, updateLanguage }
}

type Game<P extends Position, Key extends string> = {
    /** From `setUpTable` */
    texts: { text: Text<Key>; updateLanguage(): void }
    rules: Rules<P>
    /** The colours of the first and the second side */
    colors: [string, string]
    board: HTMLElement | SVGElement
    /** What the board is, for people who can't see it */
    boardName?: Key
    drawBoard(table: Table<P>): void
    /** What stands next to a side's name */
    describeSide(position: P, side: Side): string
    /** Says what to do, where "Your turn" is not enough */
    describeTurn?(table: Table<P>, opponent: string): string | null
    /** `isReplay` for what happened before, which the user has seen */
    onNewPosition?(table: Table<P>, isReplay: boolean): void
    /** What whoever started can choose from until someone joins */
    setups?(
        position: P,
    ): { label: string; isPrimary: boolean; setup: unknown }[]
    /** Buttons for the user's turn */
    buttons?(table: Table<P>): Button[]
}

/** The page around a match of two: who plays, whose turn it is, the buttons */
export function openTable<P extends Position, Key extends string>(
    game: Game<P, Key>,
) {
    const { webxdc } = window
    const { fedi, selfAddr } = webxdc
    const { text, updateLanguage } = game.texts
    const startMatch = () => newMatch(game.rules, fedi?.starter, fedi?.setup)
    const match = startMatch()
    const saidNames = new Map<string, string>()
    let isSending = false
    let sendTimer = 0
    let isMoreOpen = false
    let isReplay = true

    const sides = [element("div"), element("div")]
    const status = element("p", { "aria-live": "polite" })
    const footer = element("footer")
    document.body.append(
        sides[0],
        element("main", {}, game.board),
        sides[1],
        status,
        footer,
    )

    const nameOf = (person: string) =>
        cleanText(fedi ? fedi.names[person] : saidNames.get(person), 60) ||
        person.slice(0, 8)
    const isMe = (person: string | undefined) => person === selfAddr
    /** Ends the match: the chat takes nothing more from who was removed */
    const removedPlayer = () =>
        match.people.find((person) => fedi?.removed.includes(person))

    /** The line on the card in the chat, which is the same for everyone */
    function summaryOf({ people, result, ...rest }: Match<P>) {
        const after = { people, result, ...rest }
        if (people.length < 2) return text("seat-is-free")
        if (!result)
            return text("their-turn", {
                name: nameOf(personOn(after, positionOf(after).turn) as string),
            })
        return result.winner === null
            ? text("draw")
            : text("they-won", {
                  name: nameOf(personOn(after, result.winner) as string),
              })
    }

    function send(update: MatchUpdate) {
        isSending = true
        clearTimeout(sendTimer)
        sendTimer = window.setTimeout(() => {
            isSending = false
            draw()
        }, SEND_TIMEOUT_MS)
        const payload = fedi
            ? update
            : { ...update, from: selfAddr, name: webxdc.selfName }
        const summary = summaryOf(matchAfter(match, selfAddr, update))
        webxdc.sendUpdate({ payload, summary }, "")
        draw()
    }

    const table: Table<P> = {
        match,
        get position() {
            return positionOf(match)
        },
        get mySide() {
            return match.people.length > 1 ? sideOf(match, selfAddr) : undefined
        },
        get canMove() {
            return (
                !isSending &&
                !match.result &&
                !removedPlayer() &&
                table.mySide === positionOf(match).turn
            )
        },
        move(move) {
            if (!table.canMove || !game.rules.play(table.position, move)) return
            const n = movesIn(match)
            send({
                do: "move",
                game: match.game,
                n,
                move,
                ...(n || match.game ? {} : { against: match.people[1] }),
                ...(n ? {} : { setup: match.setup }),
            })
        },
        draw,
    }

    function describeResult({ winner, reason, points }: Result) {
        const why = text(reason as Key, {
            name: nameOf(personOn(match, winner === 0 ? 1 : 0) ?? ""),
            ...(points && {
                more: Math.max(points[0], points[1]),
                fewer: Math.min(points[0], points[1]),
            }),
        })
        if (winner === null) return `${text("draw")}. ${why}.`
        const person = personOn(match, winner) as string
        const who = isMe(person)
            ? text("you-won")
            : text("they-won", { name: nameOf(person) })
        return `${who}. ${why}.`
    }

    const hasOffered = (side: Side) =>
        [movesIn(match), movesIn(match) - 1].some(
            // an offer ends once the other side has moved
            (n) =>
                match.draws[n]?.[side] &&
                (n === movesIn(match) || table.position.turn !== side),
        )
    const offerAt = (side: Side) =>
        match.draws[movesIn(match)]?.[side]
            ? movesIn(match)
            : movesIn(match) - 1

    const ownButtons = () =>
        table.canMove ? (game.buttons?.(table) ?? []) : []
    // A question with several answers takes the whole row
    const isQuestion = (own: Button[]) => own.length > 2

    function describe() {
        const { mySide } = table
        const removed = removedPlayer()
        if (removed) return text("player-removed", { name: nameOf(removed) })
        if (match.people.length < 2)
            return text(
                isMe(match.people[0]) ? "waiting-for-player" : "seat-is-free",
            )
        if (match.result) return describeResult(match.result)
        const turn = personOn(match, table.position.turn) as string
        if (mySide !== undefined) {
            const other: Side = mySide ? 0 : 1
            const opponent = nameOf(personOn(match, other) as string)
            if (hasOffered(other) && !isQuestion(ownButtons()))
                return text("they-offer-draw", { name: opponent })
            const special = game.describeTurn?.(table, opponent)
            if (special) return special
            if (hasOffered(mySide)) return text("you-offered-draw")
        }
        return isMe(turn)
            ? text("your-turn")
            : text("their-turn", { name: nameOf(turn) })
    }

    function buttons(): Button[] {
        const current = match.game
        const { mySide } = table
        if (removedPlayer()) return []
        if (match.people.length < 2)
            return isMe(match.people[0])
                ? (game.setups?.(table.position) ?? []).map(
                      ({ setup, ...button }) => ({
                          ...button,
                          onPress: () =>
                              send({ do: "setup", game: current, setup }),
                      }),
                  )
                : [
                      {
                          label: text("play"),
                          isPrimary: true,
                          onPress: () => send({ do: "join", game: current }),
                      },
                  ]
        if (mySide === undefined) return []
        if (match.result)
            return [
                {
                    label: text("play-again"),
                    isPrimary: true,
                    onPress: () => send({ do: "again", game: current }),
                },
            ]
        const other: Side = mySide ? 0 : 1
        const own = ownButtons()
        if (isQuestion(own)) return own
        if (isMoreOpen)
            return [
                {
                    label: text("give-up"),
                    onPress: () => send({ do: "resign", game: current }),
                },
                ...(game.rules.canDraw && !hasOffered(mySide)
                    ? [
                          {
                              label: text("offer-draw"),
                              onPress: () => {
                                  isMoreOpen = false
                                  send({
                                      do: "draw",
                                      game: current,
                                      n: movesIn(match),
                                  })
                              },
                          },
                      ]
                    : []),
                {
                    label: text("keep-playing"),
                    onPress: () => {
                        isMoreOpen = false
                        draw()
                    },
                },
            ]
        const more = {
            label: text("more"),
            onPress: () => {
                isMoreOpen = true
                draw()
            },
        }
        if (hasOffered(other))
            return [
                {
                    label: text("accept-draw"),
                    onPress: () =>
                        send({ do: "draw", game: current, n: offerAt(other) }),
                },
                more,
            ]
        return [...own, more]
    }

    function draw() {
        updateLanguage()
        if (game.boardName)
            game.board.setAttribute("aria-label", text(game.boardName))
        const { position, mySide } = table
        // The user's own side is at the bottom, as on the board
        const bottom = mySide ?? 0
        sides.forEach((row, i) => {
            const side: Side = i ? bottom : bottom ? 0 : 1
            const person = personOn(match, side)
            const dot = element("i")
            dot.style.background = game.colors[side]
            row.className =
                match.people.length > 1 &&
                !match.result &&
                !removedPlayer() &&
                position.turn === side
                    ? "side turn"
                    : "side"
            row.replaceChildren(
                dot,
                element(
                    "b",
                    { dir: "auto" },
                    !person
                        ? text("free-seat")
                        : isMe(person)
                          ? text("you")
                          : nameOf(person),
                ),
                element("span", {}, game.describeSide(position, side)),
            )
        })
        game.drawBoard(table)
        const description = describe()
        if (status.textContent !== description) status.textContent = description
        footer.replaceChildren(
            ...buttons().map(({ label, onPress, isPrimary }) =>
                element(
                    "button",
                    {
                        onclick: onPress,
                        class: isPrimary ? "primary" : "",
                        ...(isSending && { disabled: "" }),
                    },
                    label,
                ),
            ),
        )
    }

    webxdc.setUpdateListener(
        ({ payload, sender: known, serial, max_serial }) => {
            if (!isRecord(payload)) return
            const sender = known ?? (fedi ? "" : cleanText(payload.from, 200))
            if (!sender) return
            if (!fedi) saidNames.set(sender, cleanText(payload.name, 60))
            const before = [match.game, movesIn(match), match.result]
            takeUpdate(match, sender, payload)
            if (isMe(sender)) isSending = false
            const after = [match.game, movesIn(match), match.result]
            if (after.some((value, i) => value !== before[i])) {
                isMoreOpen = false
                game.onNewPosition?.(table, isReplay || serial < max_serial)
            }
            // Elsewhere nothing says when all of what is new is here
            if (!fedi) draw()
        },
        0,
    )
    fedi?.onRestart(() => {
        isReplay = true
        Object.assign(match, startMatch())
        game.onNewPosition?.(table, true)
    })
    fedi?.onChange(() => {
        isReplay = false
        draw()
    })
    isReplay = false
    draw()
    return table
}
