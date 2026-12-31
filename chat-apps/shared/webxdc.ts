/** What the chat gives an app: the open webxdc format, and Fedi's extras. */
export interface Webxdc {
    selfAddr: string
    selfName: string
    sendUpdate(update: { payload: unknown; summary?: string }, _: ""): void
    setUpdateListener(listener: (update: Update) => void, serial: number): void
    /** Missing in other messengers. */
    fedi?: {
        language: string
        names: Record<string, string>
        /** Who started the app in the chat. */
        starter: string
        /** What it was started with: comes from the chat and can be anything. */
        setup: unknown
        /** Who was removed from the app: nothing more comes from them. */
        removed: Array<string>
        /** No more updates fit. */
        isFull: boolean
        onChange(listener: () => void): void
        /** Forget everything: every update comes again. */
        onRestart(listener: () => void): void
        /** What the chat sends if the page closes before it does. */
        setPending(update: { payload: unknown; summary?: string } | null): void
    }
}

export interface Update {
    payload: unknown
    serial: number
    max_serial: number
    summary?: string
    /** Who sent it, as the chat knows it. Missing in other messengers. */
    sender?: string
}

declare global {
    interface Window {
        webxdc: Webxdc
    }
}
