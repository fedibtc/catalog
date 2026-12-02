"use client"

import { Button, Text } from "@fedibtc/ui"
import { useEffect, useState } from "react"
import Flex from "../components/flex"
import { ClosingFederation } from "./federations"

const formatDate = (unixSeconds: number) =>
    new Date(unixSeconds * 1000).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
    })

// Inside Fedi's browser the app's own scheme opens the join screen in one tap;
// elsewhere the universal link opens the app, or offers to install it
const joinLink = (invite: string, isInFedi: boolean) =>
    isInFedi
        ? `fedi://join?id=${invite}`
        : `https://app.fedi.xyz/link?screen=join&id=${invite}`

export default function ClosingFederationList({
    federations,
}: {
    federations: ClosingFederation[]
}) {
    const [isInFedi, setIsInFedi] = useState(false)

    useEffect(() => {
        // eslint-disable-next-line
        setIsInFedi(Boolean(window.fediInternal))
    }, [])

    return (
        <Flex col className="w-full items-center">
            <Flex col gap={4} p={4} width="full" className="max-w-[480px]">
                <Text variant="h1" weight="medium">
                    Closing federations
                </Text>
                <Text>
                    These federations are closing. If you had money in one of
                    them, open it in the Fedi app on your phone and move your
                    money out before it closes.
                </Text>

                {federations.length === 0 && (
                    <Text variant="caption">
                        No federations are closing right now.
                    </Text>
                )}

                <Flex col gap={2}>
                    {federations.map((federation) => (
                        <Flex
                            key={federation.invite}
                            align="center"
                            gap={4}
                            className="p-4 rounded-lg border border-extraLightGrey border-solid"
                            data-testid="closing-federation"
                        >
                            <Flex col gap={1} grow>
                                <Text weight="medium">{federation.name}</Text>
                                <Text variant="caption">
                                    Closes {formatDate(federation.endsAt)}
                                </Text>
                            </Flex>
                            <Button
                                href={joinLink(federation.invite, isInFedi)}
                                className="bg-black text-white h-8 p-4 shrink-0"
                                variant="secondary"
                            >
                                Open in Fedi
                            </Button>
                        </Flex>
                    ))}
                </Flex>
            </Flex>
        </Flex>
    )
}
