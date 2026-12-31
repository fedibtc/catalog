// control characters, line breaks, and marks that turn the text around them
const UNWANTED =
    /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g

/** One line of at most `max` characters, or "" for what isn't text. */
export function cleanText(value: unknown, max: number): string {
    if (typeof value !== "string") return ""
    const line = value
        .slice(0, max * 4)
        .replace(UNWANTED, " ")
        .trim()
    return Array.from(line).slice(0, max).join("").trim()
}

export function isId(value: unknown): value is string {
    return typeof value === "string" && /^[a-z0-9]{1,16}$/.test(value)
}

export function newId(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(10))
    return Array.from(bytes, (byte) => (byte % 36).toString(36)).join("")
}

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value)
}
