import type { Metadata } from "next"
import { closingFederations } from "./federations"
import ClosingFederationList from "./list"

export const metadata: Metadata = {
    title: "Closing federations",
    description: "Open a closing federation in Fedi to move your money out",
}

// re-render hourly so a federation drops off once its end time passes:
// the app no longer lets anyone join it then
export const revalidate = 3600

// the federations that can still be joined, soonest closing first
function joinableFederations() {
    const now = Date.now() / 1000
    return closingFederations
        .filter((federation) => federation.endsAt > now)
        .sort((a, b) => a.endsAt - b.endsAt || a.name.localeCompare(b.name))
}

export default function ClosingFederationsPage() {
    return <ClosingFederationList federations={joinableFederations()} />
}
