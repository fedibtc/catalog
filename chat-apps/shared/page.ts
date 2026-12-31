import type { Webxdc } from "./webxdc"

type Child = Node | string

/** An element with attributes; `onclick` and the like take a function. */
export function element<Tag extends keyof HTMLElementTagNameMap>(
    tag: Tag,
    attributes: Record<string, string | ((event: never) => void)> = {},
    ...children: Array<Child>
): HTMLElementTagNameMap[Tag] {
    const made = document.createElement(tag)
    for (const [name, value] of Object.entries(attributes)) {
        if (typeof value === "string") made.setAttribute(name, value)
        else made.addEventListener(name.slice(2), value as EventListener)
    }
    made.append(...children)
    return made
}

/** A line icon on a 24 x 24 grid. */
export function icon(path: string): SVGSVGElement {
    const xmlns = "http://www.w3.org/2000/svg"
    const svg = document.createElementNS(xmlns, "svg")
    svg.setAttribute("viewBox", "0 0 24 24")
    svg.setAttribute("aria-hidden", "true")
    const line = document.createElementNS(xmlns, "path")
    line.setAttribute("d", path)
    svg.append(line)
    return svg
}

export const TRASH = "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"

const BASE_CSS = `
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{height:100%;margin:0}
body{background:var(--background);color:var(--text);font:16px/1.35 system-ui,sans-serif;-webkit-text-size-adjust:100%}
button,input{font:inherit;color:inherit;background:none;border:0;margin:0;padding:0;border-radius:0}
button{cursor:pointer;touch-action:manipulation;-webkit-user-select:none;user-select:none}
button:disabled{cursor:default}
input{outline:0;min-width:0}
:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
input:focus-visible{outline:0}
svg{width:24px;height:24px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
`

/** Styles the page and returns its texts in the reader's language. */
export function setUpPage<Key extends string>(
    webxdc: Webxdc,
    strings: { en: Record<Key, string> } & Record<
        string,
        Partial<Record<Key, string>>
    >,
    css: string,
) {
    let language = ""
    const labels: Array<() => void> = []
    document.head.append(element("style", {}, BASE_CSS + css))

    /** Call it before drawing: the language can change while the app is open. */
    function updateLanguage() {
        const wanted = webxdc.fedi?.language ?? navigator.language
        const found =
            [wanted, wanted.split("-")[0]].find((code) =>
                Object.prototype.hasOwnProperty.call(strings, code),
            ) ?? "en"
        if (found === language) return
        language = found
        document.documentElement.lang = language
        // "ara" is Arabic in Latin letters, which runs from left to right
        document.documentElement.dir = language === "ar" ? "rtl" : "ltr"
        for (const update of labels) update()
    }
    updateLanguage()

    const t = (key: Key, values: Record<string, string | number> = {}) =>
        (strings[language][key] ?? strings.en[key]).replace(
            /{{(\w+)}}/g,
            (_, name: string) => String(values[name]),
        )

    return {
        t,
        updateLanguage,
        /** A text that stays right when the language changes. */
        label(key: Key): Text {
            const text = document.createTextNode("")
            const update = () => (text.data = t(key))
            labels.push(update)
            update()
            return text
        },
        /** The same for attributes of an element. */
        labelled<Made extends Element>(
            made: Made,
            key: Key,
            ...attributes: Array<string>
        ): Made {
            const update = () => {
                for (const name of attributes) made.setAttribute(name, t(key))
            }
            labels.push(update)
            update()
            return made
        },
    }
}

/** Runs `draw` once in the next frame, however often it is asked to. */
export function oncePerFrame(draw: () => void): () => void {
    let asked = false
    return () => {
        if (asked) return
        asked = true
        requestAnimationFrame(() => {
            asked = false
            draw()
        })
    }
}

/** Calls `leave` when the page closes or goes to the background. */
export function onLeave(leave: () => void) {
    window.addEventListener("pagehide", leave)
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) leave()
    })
}
