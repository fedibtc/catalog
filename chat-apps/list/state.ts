import { cleanText, isId } from "../shared/clean"

export const MAX_TITLE = 80
export const MAX_TEXT = 200
export const MAX_ITEMS = 500

export interface Item {
    text: string
    done: boolean
    /** Who does it. */
    who?: string
}

export interface List {
    title: string
    items: Map<string, Item>
}

export type Op =
    | { type: "title"; text: string }
    | { type: "add"; id: string; text: string }
    | { type: "rename"; id: string; text: string }
    | { type: "tick"; id: string; done: boolean }
    | { type: "take"; id: string; on: boolean }
    | { type: "delete"; id: string }

export const emptyList = (): List => ({ title: "", items: new Map() })

export const copyList = (list: List): List => ({
    title: list.title,
    items: new Map(list.items),
})

export const countDone = (list: List) =>
    Array.from(list.items.values()).filter((item) => item.done).length

/** Items are replaced, never changed, so that a copy can share them. */
export function applyToList(
    list: List,
    op: Record<string, unknown>,
    sender: string,
) {
    const { items } = list
    if (op.type === "title") {
        list.title = cleanText(op.text, MAX_TITLE)
        return
    }
    if (!isId(op.id)) return
    const item = items.get(op.id)
    const text = cleanText(op.text, MAX_TEXT)

    if (op.type === "add") {
        if (!item && text && items.size < MAX_ITEMS)
            items.set(op.id, { text, done: false })
        return
    }
    if (!item) return
    switch (op.type) {
        case "rename":
            if (text) items.set(op.id, { ...item, text })
            break
        case "tick":
            items.set(op.id, { ...item, done: op.done === true })
            break
        case "take":
            // the first one gets it, and only they can give it back
            if (op.on === true && !item.who)
                items.set(op.id, { ...item, who: sender })
            if (op.on === false && item.who === sender)
                items.set(op.id, { ...item, who: undefined })
            break
        case "delete":
            items.delete(op.id)
            break
    }
}
