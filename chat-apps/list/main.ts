import { cleanText, newId } from "../shared/clean"
import {
    TRASH,
    element,
    icon,
    onLeave,
    oncePerFrame,
    setUpPage,
} from "../shared/page"
import { share } from "../shared/share"
import {
    Item,
    List,
    MAX_ITEMS,
    MAX_TEXT,
    MAX_TITLE,
    Op,
    applyToList,
    copyList,
    countDone,
    emptyList,
} from "./state"
import strings from "./strings.json"
import { css } from "./style"

const { webxdc } = window
const { t, label, labelled, updateLanguage } = setUpPage(webxdc, strings, css)

const countText = (list: List) =>
    list.items.size
        ? t("count", { done: countDone(list), all: list.items.size })
        : ""

const shared = share<List, Op>(
    webxdc,
    {
        empty: emptyList,
        copy: copyList,
        apply: applyToList,
        summary: (list) => countText(list) || list.title,
        wait: 0,
    },
    oncePerFrame(render),
)

const title = element("button", { class: "title", dir: "auto" })
const count = element("p", { class: "count" })
const full = element("p", { class: "full", role: "status" }, label("full"))
const rows = element("ul")
const input = element("input", {
    dir: "auto",
    maxlength: String(MAX_TEXT),
    enterkeyhint: "enter",
    autocomplete: "off",
    oninput: showAddButton,
    onkeydown: (event: KeyboardEvent) => {
        if (event.key === "Enter" && !event.isComposing) add()
    },
})
const addButton = element(
    "button",
    { class: "add-button", onpointerdown: keepFocus, onclick: add },
    label("add"),
)
const addRow = element(
    "div",
    { class: "add" },
    icon("M12 5v14M5 12h14"),
    input,
    addButton,
)
labelled(input, "add-something", "placeholder", "aria-label")
const heading = element("h1", {}, title)
document.body.append(element("main", {}, heading, count, full, rows, addRow))

title.addEventListener("click", () =>
    editText(title, shared.state().title, MAX_TITLE, (text) =>
        shared.send({ type: "title", text }),
    ),
)

/** A button that is pressed while a field has the keyboard leaves it open. */
function keepFocus(event: Event) {
    event.preventDefault()
}

function showAddButton() {
    addButton.hidden = !cleanText(input.value, MAX_TEXT)
}

function add() {
    const text = cleanText(input.value, MAX_TEXT)
    if (!text) return
    shared.send({ type: "add", id: newId(), text })
    input.value = ""
    showAddButton()
    render()
    window.scrollTo(0, document.body.scrollHeight)
}

/** Puts a field in the place of `shown` until Enter or a tap elsewhere. */
function editText(
    shown: HTMLElement,
    before: string,
    max: number,
    save: (text: string) => void,
) {
    const field = element("input", {
        class: `${shown.className} field`,
        dir: "auto",
        maxlength: String(max),
        "aria-label": before || t("name-list"),
        enterkeyhint: "done",
        autocomplete: "off",
    })
    let open = true
    const close = (keep: boolean) => {
        if (!open) return
        open = false
        const text = cleanText(field.value, max)
        field.replaceWith(shown)
        if (keep && text && text !== before) save(text)
        render()
    }
    field.value = before
    field.addEventListener("blur", ({ relatedTarget }) => {
        // the delete button is there only as long as the field is
        const remove = field.parentElement?.querySelector(".remove")
        if (!remove || relatedTarget !== remove) close(true)
    })
    field.addEventListener("keydown", (event) => {
        if (event.isComposing) return
        if (event.key === "Enter") close(true)
        if (event.key === "Escape") close(false)
    })
    shown.replaceWith(field)
    field.focus()
}

interface Row {
    root: HTMLLIElement
    show(item: Item): void
}

function makeRow(id: string): Row {
    let item: Item
    const tick = element(
        "button",
        {
            class: "tick",
            role: "checkbox",
            onclick: () => shared.send({ type: "tick", id, done: !item.done }),
        },
        element("span", {}, icon("M6 12.5l4 4 8-9")),
    )
    const text = element("button", {
        class: "text",
        dir: "auto",
        onclick: () => {
            root.classList.add("editing")
            editText(text, item.text, MAX_TEXT, (changed) =>
                shared.send({ type: "rename", id, text: changed }),
            )
        },
    })
    const name = element("span", { dir: "auto" })
    const who = element(
        "button",
        {
            class: "who",
            onclick: () => shared.send({ type: "take", id, on: !item.who }),
        },
        name,
    )
    const remove = element(
        "button",
        {
            class: "remove",
            onpointerdown: keepFocus,
            onclick: () => shared.send({ type: "delete", id }),
        },
        icon(TRASH),
    )
    const root = element("li", {}, tick, text, who, remove)

    return {
        root,
        show(now) {
            item = now
            const isFull = shared.isFull()
            const isMine = item.who === shared.self
            root.classList.toggle("done", item.done)
            root.classList.toggle("editing", !text.isConnected)
            tick.setAttribute("aria-checked", String(item.done))
            tick.setAttribute("aria-label", item.text)
            remove.setAttribute("aria-label", t("delete"))
            tick.disabled = text.disabled = isFull
            text.textContent = item.text
            name.textContent = !item.who
                ? t("ill-do-it")
                : isMine
                  ? t("you")
                  : shared.nameOf(item.who)
            name.className = !item.who
                ? "free"
                : isMine
                  ? "mine"
                  : `tint${tintOf(item.who)}`
            who.hidden = !item.who && (item.done || isFull)
            who.disabled = isFull || (!!item.who && !isMine)
            if (isMine) who.setAttribute("aria-label", t("take-off"))
            else who.removeAttribute("aria-label")
        },
    }
}

/** One of 4 colours, the same for a person on every phone. */
function tintOf(id: string): number {
    let sum = 0
    for (const char of id) sum = Math.imul(sum ^ char.charCodeAt(0), 16777619)
    return (sum >>> 16) % 4
}

const shownRows = new Map<string, Row>()

function render() {
    updateLanguage()
    const list = shared.state()
    const isFull = shared.isFull()
    title.textContent = list.title || t("name-list")
    title.classList.toggle("empty", !list.title)
    title.disabled = isFull
    count.textContent = countText(list)
    full.hidden = !isFull
    addRow.hidden = isFull || list.items.size >= MAX_ITEMS

    shownRows.forEach((row, id) => {
        if (list.items.has(id)) return
        shownRows.delete(id)
        row.root.remove()
    })
    let index = 0
    list.items.forEach((item, id) => {
        const row = shownRows.get(id) ?? makeRow(id)
        shownRows.set(id, row)
        const there = rows.children[index++] ?? null
        if (there !== row.root) rows.insertBefore(row.root, there)
        row.show(item)
    })
}

showAddButton()
render()
onLeave(shared.flush)
