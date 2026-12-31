/*! chess.js

Copyright (c) 2025, Jeff Hlywa (jhlywa@gmail.com)
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice,
   this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE
LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
POSSIBILITY OF SUCH DAMAGE.
*/
import { Chess, DEFAULT_POSITION } from "chess.js"

import type { Position, Rules } from "../shared/match"

export type ChessPosition = Position & {
    /** The board, whose turn it is and so on, as chess players write it */
    fen: string
    /** The positions so far, as the game is a draw when one comes three times */
    seen: string[]
    /** The last move's two squares */
    last: [string, string] | null
}

export type ChessMove = { from: string; to: string; promotion?: string }

export const chessBoard = ({ fen }: ChessPosition) => new Chess(fen)

/** All of a FEN but its two counters */
const placeOf = (fen: string) => fen.split(" ").slice(0, 4).join(" ")

function endOf(board: Chess, seen: string[]) {
    if (board.isCheckmate()) return "checkmate"
    if (board.isStalemate()) return "stalemate"
    if (board.isInsufficientMaterial()) return "fewPieces"
    const place = placeOf(board.fen())
    if (seen.filter((p) => p === place).length > 2) return "repetition"
    if (board.isDrawByFiftyMoves()) return "fiftyMoves"
    return null
}

export const chess: Rules<ChessPosition> = {
    canDraw: true,

    start: () => ({
        fen: DEFAULT_POSITION,
        seen: [placeOf(DEFAULT_POSITION)],
        turn: 0,
        last: null,
        result: null,
    }),

    play(position, move) {
        if (position.result || !move || typeof move !== "object") return null
        const { from, to, promotion } = move as Record<string, unknown>
        const board = chessBoard(position)
        let made
        try {
            made = board.move({
                from: String(from),
                to: String(to),
                promotion: String(promotion ?? "q"),
            })
        } catch {
            return null
        }
        const seen = [...position.seen, placeOf(made.after)]
        const reason = endOf(board, seen)
        return {
            fen: made.after,
            seen,
            turn: position.turn ? 0 : 1,
            last: [made.from, made.to],
            result: reason
                ? {
                      winner: reason === "checkmate" ? position.turn : null,
                      reason,
                  }
                : null,
        }
    },
}
