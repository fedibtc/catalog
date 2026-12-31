import { expect, test } from "bun:test"
import { distanceToLine, keepOnBoard, simplify, wrapText } from "./geometry"
import { MAX_POINTS } from "./state"

test("a simplified way is short, whole and close to the finger's", () => {
    const finger = Array.from({ length: 400 }, (_, at) => [
        100 + at * 1.5,
        500 + 80 * Math.sin(at / 20),
    ])
    const way = simplify(finger.flat())
    expect(way.length / 2).toBeLessThan(80)
    expect(way.every(Number.isInteger)).toBe(true)
    for (const [x, y] of finger) {
        let nearest = Infinity
        for (let at = 0; at + 3 < way.length; at += 2)
            nearest = Math.min(
                nearest,
                distanceToLine(
                    x,
                    y,
                    way[at],
                    way[at + 1],
                    way[at + 2],
                    way[at + 3],
                ),
            )
        expect(nearest).toBeLessThan(1.6)
    }
})

test("straight lines, dots and wild scribbles", () => {
    expect(simplify([0, 0, 5, 5.1, 10, 10])).toEqual([0, 0, 10, 10])
    expect(simplify([7.4, 7.4])).toEqual([7, 7])
    expect(simplify([7.4, 7.4, 7.1, 7.2])).toEqual([7, 7])
    expect(simplify([-50, 5, 2_000, 5])).toEqual([0, 5, 1000, 5])
    const wild = Array.from({ length: 40_000 }, (_, at) => (at * 7919) % 1000)
    expect(simplify(wild).length).toBeLessThanOrEqual(MAX_POINTS * 2)
})

test("a box stays on the board", () => {
    const box = { left: 10, top: 10, right: 60, bottom: 60 }
    expect(keepOnBoard(box, -500, 5)).toEqual([-10, 5])
    expect(keepOnBoard(box, 5_000, 5_000)).toEqual([940, 1140])
    // text that was put at a corner
    const over = { left: -90, top: -20, right: 110, bottom: 20 }
    expect(keepOnBoard(over, 0, 0)).toEqual([90, 20])
    const wide = { left: -10, top: 0, right: 1_020, bottom: 50 }
    expect(keepOnBoard(wide, 300, 0)).toEqual([-5, 0])
})

test("text breaks between words, and long words between letters", () => {
    expect(wrapText("we meet at the pitch", 8)).toEqual([
        "we meet",
        "at the",
        "pitch",
    ])
    expect(wrapText("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"])
    // a letter and its mark stay together
    expect(
        wrapText("กำที่ที่ที่", 4).every((line) => !/^\p{M}/u.test(line)),
    ).toBe(true)
})
