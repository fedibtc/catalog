import type { Metadata } from "next"
import { closingFederations } from "./federations"
import ClosingFederationList from "./list"

export const metadata: Metadata = {
    title: "Closing federations",
    description: "Open a closing federation in Fedi to move your money out",
}

// re-render hourly so a federation shows as closed once its end time passes
export const revalidate = 3600

// still closing first, soonest first; then the ones that have closed
function federationsByStatus() {
    const now = Date.now() / 1000
    return closingFederations
        .map((federation) => ({
            ...federation,
            hasEnded: federation.endsAt <= now,
        }))
        .sort(
            (a, b) =>
                Number(a.hasEnded) - Number(b.hasEnded) ||
                a.endsAt - b.endsAt ||
                a.name.localeCompare(b.name),
        )
}

export default function ClosingFederationsPage() {
    return <ClosingFederationList federations={federationsByStatus()} />
}
