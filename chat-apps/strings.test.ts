import { expect, test } from "bun:test"
import chess from "./chess/meta.json"
import chessStrings from "./chess/strings.json"
import go from "./go/meta.json"
import goStrings from "./go/strings.json"
import list from "./list/meta.json"
import listStrings from "./list/strings.json"
import marbles from "./marbles/meta.json"
import marblesStrings from "./marbles/strings.json"
import tableStrings from "./shared/table-strings.json"
import whiteboard from "./whiteboard/meta.json"
import whiteboardStrings from "./whiteboard/strings.json"

const LANGUAGES = "am ar ara en es fr id my pt rn rw so sw th tl uk".split(" ")

const placeholders = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort()

test.each([
    ["list", list, listStrings],
    ["whiteboard", whiteboard, whiteboardStrings],
    ["marbles", marbles, marblesStrings],
    ["chess", chess, chessStrings],
    ["go", go, goStrings],
    ["every match", list, tableStrings],
])("%s has every text in every language", (_, { name, about }, strings) => {
    expect(Object.keys(name).sort()).toEqual(LANGUAGES)
    expect(Object.keys(about).sort()).toEqual(LANGUAGES)
    expect(Object.keys(strings).sort()).toEqual(LANGUAGES)
    const english: Record<string, string> = strings.en
    for (const texts of Object.values<Record<string, string>>(strings)) {
        expect(Object.keys(texts)).toEqual(Object.keys(english))
        for (const [key, text] of Object.entries(texts)) {
            expect(text.trim()).not.toBe("")
            expect(placeholders(text)).toEqual(placeholders(english[key]))
        }
    }
})
